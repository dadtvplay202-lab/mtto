![![alt text](image.png)# Guía de Subida a cPanel (`mtto.dadtvplay.com`)

Sigue estos 5 pasos cuando termines las pruebas en tu PC y quieras subir el sistema a tu dominio en **cPanel**:

### Paso 1: Compilar el Frontend en tu PC
En la carpeta `agromar-mtto`, ejecuta:
```powershell
npm.cmd run build
```
Esto generará la carpeta `dist/` lista para producción.

### Paso 2: Crear el subdominio en cPanel
1. Ingresa a tu cPanel de `dadtvplay.com` → **Dominios** → **Crear un nuevo dominio**.
2. Escribe por ejemplo `mtto.dadtvplay.com` (similar a `prestamos.dadtvplay.com`).
3. Anota la carpeta raíz que crea cPanel (por ejemplo `/home/usuario/mtto.dadtvplay.com`).

### Paso 3: Crear la Base de Datos MySQL
1. En cPanel → **Asistente de Base de Datos MySQL**:
   - Crea la base de datos (ej. `dadtvpla_agromar_mtto`).
   - Crea un usuario con contraseña segura y dale **Todos los privilegios**.
2. Abre **phpMyAdmin**, selecciona esa base de datos → pestaña **Importar** → sube el archivo `cpanel-api/database.sql`.

### Paso 4: Subir los archivos al Administrador de Archivos
1. Entra a la carpeta de tu subdominio (`mtto.dadtvplay.com`).
2. Sube **todo el contenido de `dist/`** (incluyendo `.htaccess`, `index.html`, `assets/`, `manifest.json`, `agromar-logo.svg`).
3. Crea una subcarpeta llamada **`api`** dentro del subdominio y sube dentro de ella los 3 archivos de `cpanel-api/`:
   - `config.php`
   - `index.php`
   - `.htaccess`
4. Edita `api/config.php` con tu `DB_NAME`, `DB_USER` y `DB_PASS`.

### Paso 5: Verificar
- Abre `https://mtto.dadtvplay.com/api/health` → debe responder `{"ok":true,"engine":"php-mysql-cpanel",...}`.
- Abre `https://mtto.dadtvplay.com` desde tu PC o celular ¡y listo! En el celular puedes tocar **Agregar a pantalla de inicio** para instalarlo como App.
