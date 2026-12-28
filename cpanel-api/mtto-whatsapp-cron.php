<?php
/**
 * Notificador Automático 7:00 AM - Agromar Mtto Pro (cPanel Cron + Prueba Web)
 *
 * Configurar en cPanel -> Trabajos Cron (Cron Jobs):
 *   Minuto: 0 | Hora: 7 | Día: * | Mes: * | Día semana: *
 *   Comando: /usr/local/bin/php /home/TU_USUARIO_CPANEL/public_html/TU_SUBDOMINIO/api/mtto-whatsapp-cron.php >/dev/null 2>&1
 *
 * También puede invocarse manualmente desde la web:
 *   GET /api/mtto-whatsapp-cron.php?force=1
 */

if (php_sapi_name() !== 'cli') {
    @set_time_limit(180);
    header('Content-Type: application/json; charset=utf-8');
    header('Access-Control-Allow-Origin: *');
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization');
    if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

require_once __DIR__ . '/config.php';

function normText(string $str): string {
    $s = mb_strtolower($str, 'UTF-8');
    $s = strtr($s, [
        'á'=>'a','é'=>'e','í'=>'i','ó'=>'o','ú'=>'u','ü'=>'u','ñ'=>'n',
        'Á'=>'a','É'=>'e','Í'=>'i','Ó'=>'o','Ú'=>'u','Ü'=>'u','Ñ'=>'n',
    ]);
    $s = preg_replace('/\(.*?\)/', ' ', $s);
    $s = preg_replace('/[^a-z0-9\s]/', ' ', $s);
    $s = preg_replace('/\s+/', ' ', $s);
    return trim($s);
}

function isSupervisorRole(string $role, string $username): bool {
    if (strtolower($username) === 'sup_alex') return true;
    return in_array($role, [
        'ADMIN', 'JEFE_PLANTA', 'JEFE_PRODUCCION', 'JEFE_MTTO',
        'SUPERVISOR_MTTO', 'SUPERVISOR_PROYECTOS', 'PLANNER', 'CALIDAD',
    ], true);
}

function activityAssignedToUser(array $assignedPersonnel, array $user, array $allUsers): bool {
    $normUser = normText($user['username'] ?? '');
    $normFull = normText($user['fullName'] ?? '');
    $otherUsernames = [];
    foreach ($allUsers as $ou) {
        $un = normText($ou['username'] ?? '');
        if ($un !== '' && $un !== $normUser) {
            $otherUsernames[$un] = true;
        }
    }

    $userTokens = [];
    if (strlen($normUser) >= 3) $userTokens[$normUser] = true;
    foreach (explode(' ', $normFull) as $w) {
        if (strlen($w) >= 3) $userTokens[$w] = true;
    }

    foreach ($assignedPersonnel as $person) {
        $normPerson = normText((string)$person);
        if ($normPerson === '') continue;
        if ($normPerson === $normUser || $normPerson === $normFull) return true;
        if (isset($otherUsernames[$normPerson])) continue;

        $personWords = explode(' ', $normPerson);
        foreach (array_keys($userTokens) as $token) {
            if (isset($otherUsernames[$token])) continue;
            if (in_array($token, $personWords, true) || $normPerson === $token) return true;
            if (strlen($token) >= 4) {
                $prefix = substr($token, 0, 4);
                foreach ($personWords as $pw) {
                    if (strlen($pw) >= 4 && (str_starts_with($pw, $prefix) || str_starts_with($token, substr($pw, 0, 4)))) {
                        return true;
                    }
                }
            }
        }
    }
    return false;
}

function formatPhone(string $rawPhone, string $countryCode): string {
    $digits = preg_replace('/\D+/', '', $rawPhone);
    $cc = preg_replace('/\D+/', '', $countryCode ?: '51');
    if ($digits === '') return '';
    if (str_starts_with($digits, $cc) && strlen($digits) >= strlen($cc) + 8) {
        return $digits;
    }
    return $cc . $digits;
}

function sendWhatsAppMessage(array $cfg, string $phone, string $message, ?string $callmebotKey = null): array {
    $provider = $cfg['provider'] ?? 'wasender';

    if ($provider === 'wasender') {
        $apiKey = trim($cfg['wasenderApiKey'] ?? '');
        $url = trim($cfg['wasenderUrl'] ?? '') ?: 'https://www.wasenderapi.com/api/send-message';
        if ($apiKey === '') {
            return ['ok' => false, 'error' => 'Falta configurar el API Key de WaSenderAPI'];
        }
        $payload = json_encode([
            'to' => '+' . $phone,
            'text' => $message,
        ], JSON_UNESCAPED_UNICODE);
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $payload,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 20,
            CURLOPT_HTTPHEADER => [
                'Authorization: Bearer ' . $apiKey,
                'Content-Type: application/json',
            ],
        ]);
        $resp = curl_exec($ch);
        $err = curl_error($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($err) return ['ok' => false, 'error' => $err];
        $json = json_decode((string)$resp, true);
        if ($code >= 200 && $code < 300 && empty($json['error'])) {
            return ['ok' => true, 'response' => $json];
        }
        // Si WaSenderAPI responde 429 (límite de 1 mensaje cada 5s), esperar 6s y reintentar 1 vez
        if ($code === 429) {
            sleep(6);
            $ch2 = curl_init($url);
            curl_setopt_array($ch2, [
                CURLOPT_POST => true,
                CURLOPT_POSTFIELDS => $payload,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 20,
                CURLOPT_HTTPHEADER => [
                    'Authorization: Bearer ' . $apiKey,
                    'Content-Type: application/json',
                ],
            ]);
            $resp2 = curl_exec($ch2);
            $err2 = curl_error($ch2);
            $code2 = curl_getinfo($ch2, CURLINFO_HTTP_CODE);
            curl_close($ch2);
            if (!$err2) {
                $json2 = json_decode((string)$resp2, true);
                if ($code2 >= 200 && $code2 < 300 && empty($json2['error'])) {
                    return ['ok' => true, 'response' => $json2];
                }
                return ['ok' => false, 'error' => $json2['message'] ?? $json2['error'] ?? ("HTTP {$code2}: " . substr((string)$resp2, 0, 140))];
            }
        }
        return ['ok' => false, 'error' => $json['message'] ?? $json['error'] ?? ("HTTP {$code}: " . substr((string)$resp, 0, 140))];
    }

    if ($provider === 'ultramsg') {
        $instanceId = trim($cfg['ultramsgInstanceId'] ?? '');
        $token = trim($cfg['ultramsgToken'] ?? '');
        if ($instanceId === '' || $token === '') {
            return ['ok' => false, 'error' => 'Falta Instance ID o Token de UltraMsg'];
        }
        $url = "https://api.ultramsg.com/{$instanceId}/messages/chat";
        $postData = http_build_query([
            'token' => $token,
            'to' => '+' . $phone,
            'body' => $message,
        ]);
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $postData,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 20,
            CURLOPT_HTTPHEADER => ['Content-Type: application/x-www-form-urlencoded'],
        ]);
        $resp = curl_exec($ch);
        $err = curl_error($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($err) return ['ok' => false, 'error' => $err];
        $json = json_decode((string)$resp, true);
        if ($code >= 200 && $code < 300 && empty($json['error'])) {
            return ['ok' => true, 'response' => $json];
        }
        return ['ok' => false, 'error' => $json['error'] ?? ("HTTP {$code}: " . substr((string)$resp, 0, 140))];
    }

    if ($provider === 'meta_cloud') {
        $phoneId = trim($cfg['metaPhoneNumberId'] ?? '');
        $accessToken = trim($cfg['metaAccessToken'] ?? '');
        if ($phoneId === '' || $accessToken === '') {
            return ['ok' => false, 'error' => 'Falta Phone Number ID o Access Token de Meta WhatsApp'];
        }
        $url = "https://graph.facebook.com/v19.0/{$phoneId}/messages";
        $payload = json_encode([
            'messaging_product' => 'whatsapp',
            'to' => $phone,
            'type' => 'text',
            'text' => ['body' => $message],
        ], JSON_UNESCAPED_UNICODE);
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $payload,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 20,
            CURLOPT_HTTPHEADER => [
                'Authorization: Bearer ' . $accessToken,
                'Content-Type: application/json',
            ],
        ]);
        $resp = curl_exec($ch);
        $err = curl_error($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($err) return ['ok' => false, 'error' => $err];
        $json = json_decode((string)$resp, true);
        if ($code >= 200 && $code < 300 && empty($json['error'])) {
            return ['ok' => true, 'response' => $json];
        }
        return ['ok' => false, 'error' => $json['error']['message'] ?? ("HTTP {$code}: " . substr((string)$resp, 0, 140))];
    }

    if ($provider === 'callmebot') {
        $key = trim((string)$callmebotKey);
        if ($key === '') {
            return ['ok' => false, 'error' => 'Este usuario no tiene API Key de CallMeBot registrada'];
        }
        $url = 'https://api.callmebot.com/whatsapp.php?phone=' . urlencode($phone)
            . '&text=' . urlencode($message)
            . '&apikey=' . urlencode($key);
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 20,
        ]);
        $resp = curl_exec($ch);
        $err = curl_error($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($err) return ['ok' => false, 'error' => $err];
        if ($code >= 200 && $code < 300) {
            return ['ok' => true, 'response' => trim((string)$resp)];
        }
        return ['ok' => false, 'error' => "HTTP {$code}: " . substr((string)$resp, 0, 140)];
    }

    return ['ok' => false, 'error' => 'Proveedor configurado en modo manual (selecciona UltraMsg, Meta Cloud o CallMeBot)'];
}

try {
    $pdo = getDb();
    $stmt = $pdo->query("SELECT payload_json FROM app_state WHERE id = 1 LIMIT 1");
    $row = $stmt->fetch();
    $state = ($row && !empty($row['payload_json'])) ? json_decode($row['payload_json'], true) : [];
    if (!is_array($state)) $state = [];

    // === MODO ENVÍO INMEDIATO PARA UNA NUEVA ACTIVIDAD DEL DÍA ===
    if (php_sapi_name() !== 'cli' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $rawBody = file_get_contents('php://input');
        $req = json_decode((string)$rawBody, true);
        if (is_array($req) && ($req['action'] ?? '') === 'notify_single' && is_array($req['activity'] ?? null)) {
            $act = $req['activity'];
            $cfg = is_array($req['whatsappConfig'] ?? null)
                ? array_merge($state['whatsappConfig'] ?? [], $req['whatsappConfig'])
                : ($state['whatsappConfig'] ?? []);
            $users = is_array($req['users'] ?? null) && count($req['users']) > 0
                ? $req['users']
                : ($state['users'] ?? []);

            if (empty($cfg['enabled']) || ($cfg['provider'] ?? 'manual') === 'manual') {
                echo json_encode([
                    'ok' => true,
                    'skipped' => true,
                    'sent' => 0,
                    'reason' => 'Envío automático WhatsApp desactivado o en modo manual',
                ], JSON_UNESCAPED_UNICODE);
                exit;
            }

            $countryCode = $cfg['countryCode'] ?? '51';
            $assigned = is_array($act['assignedPersonnel'] ?? null) ? $act['assignedPersonnel'] : [];
            $todayFormatted = date('d/m/Y');
            $sentCount = 0;
            $skippedNoPhone = 0;
            $errors = [];
            $details = [];

            foreach ($users as $u) {
                if (empty($u['active'])) continue;
                if (isSupervisorRole($u['role'] ?? '', $u['username'] ?? '')) continue;
                if (!activityAssignedToUser($assigned, $u, $users)) continue;

                $phone = formatPhone((string)($u['phone'] ?? ''), $countryCode);
                if ($phone === '') {
                    $skippedNoPhone++;
                    $details[] = ['user' => $u['fullName'], 'status' => 'sin_celular'];
                    continue;
                }

                $firstName = explode(' ', trim($u['fullName'] ?? $u['username']))[0];
                $st = $act['status'] ?? 'PROGRAMADO';
                $ln = $act['line'] ?? '-';
                $desc = $act['activity'] ?? '';
                $obs = trim((string)($act['observation'] ?? ''));

                $msgLines = [
                    "*AGROMAR INDUSTRIAL - NUEVA ACTIVIDAD PARA HOY*",
                    "Hola *{$firstName}*, se te asignó una nueva actividad para hoy ({$todayFormatted}):",
                    "",
                    "• [{$st}] {$desc}",
                    "• Línea: {$ln}",
                ];
                if ($obs !== '') {
                    $msgLines[] = "• Obs.: {$obs}";
                }
                $msgLines[] = "";
                $msgLines[] = "Ingresa al sistema para revisarla y registrar tu avance.";
                $message = implode("\n", $msgLines);

                if ($sentCount > 0) {
                    // WaSenderAPI exige ~5s entre mensajes consecutivos por protección anti-spam
                    sleep(6);
                }
                $res = sendWhatsAppMessage($cfg, $phone, $message, $u['callmebotKey'] ?? null);
                if ($res['ok']) {
                    $sentCount++;
                    $details[] = ['user' => $u['fullName'], 'phone' => $phone, 'status' => 'enviado'];
                } else {
                    $errors[] = "{$u['fullName']}: {$res['error']}";
                    $details[] = ['user' => $u['fullName'], 'phone' => $phone, 'status' => 'error', 'error' => $res['error']];
                }
            }

            echo json_encode([
                'ok' => true,
                'sent' => $sentCount,
                'skippedNoPhone' => $skippedNoPhone,
                'errors' => $errors,
                'details' => $details,
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }
    }

    if (empty($state)) {
        echo json_encode(['ok' => false, 'error' => 'No hay estado guardado en app_state']);
        exit;
    }

    $force = (php_sapi_name() !== 'cli' && !empty($_GET['force'])) || (in_array('--force', $argv ?? [], true));
    $targetDate = (php_sapi_name() !== 'cli' && !empty($_GET['date']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $_GET['date']))
        ? $_GET['date']
        : date('Y-m-d');

    $cfg = $state['whatsappConfig'] ?? [
        'enabled' => false,
        'sendHour' => '07:00',
        'provider' => 'manual',
        'countryCode' => '51',
    ];

    if (!$force && empty($cfg['enabled'])) {
        echo json_encode(['ok' => true, 'skipped' => true, 'reason' => 'Envío automático desactivado en configuración']);
        exit;
    }
    if (!$force && ($cfg['lastRunDate'] ?? '') === $targetDate) {
        echo json_encode(['ok' => true, 'skipped' => true, 'reason' => "Ya se enviaron los avisos para {$targetDate}"]);
        exit;
    }

    $users = $state['users'] ?? [];
    $activities = $state['activities'] ?? [];
    $countryCode = $cfg['countryCode'] ?? '51';

    // Filtrar actividades programadas o en curso para hoy (excluyendo TERMINADO)
    $todayActivities = array_values(array_filter($activities, function ($a) use ($targetDate) {
        if (($a['status'] ?? '') === 'TERMINADO') return false;
        $s = substr((string)($a['startDate'] ?? ''), 0, 10);
        $e = substr((string)($a['endDate'] ?? ''), 0, 10);
        if ($s === '') return false;
        if ($s === $targetDate) return true;
        if ($e !== '' && $s <= $targetDate && $e >= $targetDate) return true;
        return false;
    }));

    $sentCount = 0;
    $skippedNoPhone = 0;
    $errors = [];
    $details = [];

    $dateFormatted = date('d/m/Y', strtotime($targetDate));

    foreach ($users as $u) {
        if (empty($u['active'])) continue;
        if (isSupervisorRole($u['role'] ?? '', $u['username'] ?? '')) continue;

        $userTasks = [];
        foreach ($todayActivities as $act) {
            $assigned = is_array($act['assignedPersonnel'] ?? null) ? $act['assignedPersonnel'] : [];
            if (activityAssignedToUser($assigned, $u, $users)) {
                $userTasks[] = $act;
            }
        }

        // Solo enviar si el técnico tiene actividades programadas ese día
        if (count($userTasks) === 0) continue;

        $phone = formatPhone((string)($u['phone'] ?? ''), $countryCode);
        if ($phone === '') {
            $skippedNoPhone++;
            $details[] = ['user' => $u['fullName'], 'status' => 'sin_celular', 'tasks' => count($userTasks)];
            continue;
        }

        $firstName = explode(' ', trim($u['fullName'] ?? $u['username']))[0];
        $linesMsg = [];
        $linesMsg[] = "*AGROMAR INDUSTRIAL - MTTO PLANTA HUACHO*";
        $linesMsg[] = "Buenos días *{$firstName}*, tienes *" . count($userTasks) . "* actividad(es) programada(s) para hoy ({$dateFormatted}):";
        $linesMsg[] = "";
        foreach ($userTasks as $idx => $t) {
            $n = $idx + 1;
            $st = $t['status'] ?? 'PROGRAMADO';
            $ln = $t['line'] ?? '-';
            $desc = $t['activity'] ?? '';
            $linesMsg[] = "{$n}. [{$st}] {$desc} (Línea: {$ln})";
        }
        $linesMsg[] = "";
        $linesMsg[] = "Ingresa al sistema para registrar tu avance y fotos.";
        $message = implode("\n", $linesMsg);

        if ($sentCount > 0) {
            // WaSenderAPI exige ~5s entre mensajes consecutivos por protección anti-spam
            sleep(6);
        }
        $res = sendWhatsAppMessage($cfg, $phone, $message, $u['callmebotKey'] ?? null);
        if ($res['ok']) {
            $sentCount++;
            $details[] = ['user' => $u['fullName'], 'phone' => $phone, 'status' => 'enviado', 'tasks' => count($userTasks)];
        } else {
            $errors[] = "{$u['fullName']}: {$res['error']}";
            $details[] = ['user' => $u['fullName'], 'phone' => $phone, 'status' => 'error', 'error' => $res['error']];
        }
    }

    $summary = date('Y-m-d H:i') . " | Fecha: {$targetDate} | Enviados: {$sentCount}"
        . ($skippedNoPhone > 0 ? " | Sin celular: {$skippedNoPhone}" : '')
        . (count($errors) > 0 ? " | Errores: " . count($errors) : '');

    $state['whatsappConfig'] = array_merge($cfg, [
        'lastRunDate' => $targetDate,
        'lastRunSummary' => $summary,
    ]);

    $upd = $pdo->prepare("UPDATE app_state SET payload_json = :json, updated_at = NOW() WHERE id = 1");
    $upd->execute([':json' => json_encode($state, JSON_UNESCAPED_UNICODE)]);

    echo json_encode([
        'ok' => true,
        'date' => $targetDate,
        'sent' => $sentCount,
        'skippedNoPhone' => $skippedNoPhone,
        'errors' => $errors,
        'summary' => $summary,
        'details' => $details,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => $e->getMessage()], JSON_UNESCAPED_UNICODE);
}
