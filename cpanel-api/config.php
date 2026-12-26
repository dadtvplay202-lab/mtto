<?php
// Configuración de Base de Datos MySQL para cPanel (dadtvplay.com)
// Edita estos 4 valores con los datos que creaste en "Asistente de Base de Datos MySQL" de cPanel.

define('DB_HOST', 'localhost');
define('DB_NAME', 'dadtvpla_agromar_mtto');
define('DB_USER', 'dadtvpla_mtto_user');
define('DB_PASS', 'CAMBIA_ESTA_CONTRASENA');

// Zona horaria Perú
date_default_timezone_set('America/Lima');

function getDb(): PDO {
    static $pdo = null;
    if ($pdo === null) {
        $dsn = 'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4';
        $pdo = new PDO($dsn, DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);
    }
    return $pdo;
}
