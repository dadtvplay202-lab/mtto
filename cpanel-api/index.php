<?php
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

require_once __DIR__ . '/config.php';

$method = $_SERVER['REQUEST_METHOD'];
$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$route = preg_replace('#^.*/api#', '', $uri);
$route = '/' . ltrim($route, '/');

try {
    $pdo = getDb();

    if ($route === '/health') {
        echo json_encode(['ok' => true, 'engine' => 'php-mysql-cpanel', 'time' => date('c')]);
        exit;
    }

    if ($route === '/state' && $method === 'GET') {
        $stmt = $pdo->query("SELECT payload_json FROM app_state WHERE id = 1 LIMIT 1");
        $row = $stmt->fetch();
        $data = $row ? json_decode($row['payload_json'], true) : null;
        echo json_encode(['ok' => true, 'data' => $data]);
        exit;
    }

    if ($route === '/state' && ($method === 'POST' || $method === 'PUT')) {
        $raw = file_get_contents('php://input');
        $decoded = json_decode($raw, true);
        if (!is_array($decoded)) {
            http_response_code(400);
            echo json_encode(['ok' => false, 'error' => 'JSON inválido']);
            exit;
        }

        // Guardar estado completo sincronizado
        $stmt = $pdo->prepare("
            INSERT INTO app_state (id, payload_json, updated_at)
            VALUES (1, :json, NOW())
            ON DUPLICATE KEY UPDATE payload_json = VALUES(payload_json), updated_at = NOW()
        ");
        $stmt->execute([':json' => $raw]);

        // Sincronizar también en tablas relacionales para reportes SQL / auditoría
        if (!empty($decoded['forms']) && is_array($decoded['forms'])) {
            $insForm = $pdo->prepare("
                INSERT INTO official_forms (id, code, correlative, form_date, line_name, equipment_name, title, status, created_by_name, payload_json, signatures_json, updated_at)
                VALUES (:id, :code, :corr, :fdate, :line, :eq, :title, :status, :creator, :payload, :sigs, NOW())
                ON DUPLICATE KEY UPDATE
                    form_date = VALUES(form_date),
                    line_name = VALUES(line_name),
                    equipment_name = VALUES(equipment_name),
                    title = VALUES(title),
                    status = VALUES(status),
                    payload_json = VALUES(payload_json),
                    signatures_json = VALUES(signatures_json),
                    updated_at = NOW()
            ");
            foreach ($decoded['forms'] as $f) {
                $insForm->execute([
                    ':id' => $f['id'] ?? uniqid('frm_'),
                    ':code' => $f['code'] ?? 'PH-R-505',
                    ':corr' => $f['correlative'] ?? '',
                    ':fdate' => $f['date'] ?? date('Y-m-d'),
                    ':line' => $f['line'] ?? '',
                    ':eq' => $f['equipment'] ?? '',
                    ':title' => $f['title'] ?? '',
                    ':status' => $f['status'] ?? 'BORRADOR',
                    ':creator' => $f['createdByName'] ?? '',
                    ':payload' => json_encode($f['payload'] ?? [], JSON_UNESCAPED_UNICODE),
                    ':sigs' => json_encode($f['signatures'] ?? [], JSON_UNESCAPED_UNICODE),
                ]);
            }
        }

        echo json_encode(['ok' => true, 'savedAt' => date('c')]);
        exit;
    }

    http_response_code(404);
    echo json_encode(['ok' => false, 'error' => 'Ruta no encontrada: ' . $route]);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => $e->getMessage()]);
}
