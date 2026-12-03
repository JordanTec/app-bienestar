# App Bienestar

Web de seguimiento de la ansiedad con un diario de ansiedad del 1 al 5 para el paciente y un panel de lectura para el terapeuta. La demostración contiene personas y entradas ficticias. Los cambios de prueba se conservan en la misma pestaña y se pueden consultar desde ambos accesos de esa pestaña.

## Demostración

Dentro de esta carpeta, ejecuta `python3 -m http.server 8000` y abre <http://localhost:8000>. Abre **Acceso de pacientes** y guarda una nota ficticia. En la misma pestaña, abre **Acceso de terapeutas** y pulsa **Ver historial** para verla. Cada perfil puede abrir el historial y el gráfico de los últimos 7, 30 o 90 días cuando los necesite.

## Informe mensual para terapeutas

Selecciona un paciente, elige el mes y el año y pulsa **Preparar informe**. La vista incluye los registros del mes, la comparación con el mes anterior cuando hay datos, tres gráficos y una valoración editable por secciones. Las referencias a situaciones en las anotaciones sirven para orientar la revisión del terapeuta. El análisis se calcula en el navegador. El terapeuta puede editar la valoración y pulsar **Guardar PDF** para abrir la opción de guardar como PDF del navegador. La edición permanece en pantalla hasta cambiar de informe o cerrar la sesión.

## Activación del almacenamiento en línea

1. Crea un proyecto Supabase dedicado a Bienestar. En SQL Editor ejecuta `supabase.sql` y luego `patient-management.sql`. Desactiva el registro público y los métodos de enlace por correo. Las cuentas de Bienestar utilizan un identificador de correo interno con un dominio reservado y no tienen un buzón de correo.
2. Despliega `patient-admin.ts` como Edge Function **patient-admin**. La función comprueba el JWT mediante Supabase Auth y autoriza cada operación según el perfil y las asignaciones. Si el proyecto usa claves JWT modernas, configura la función con `verify_jwt = false` para delegar esa comprobación en la función. El origen configurado es `https://jordantec.github.io`.
3. Crea en Authentication un terapeuta de prueba, por ejemplo con el email interno `terapeuta_demo@cuentas.bienestar.invalid`. Establece una contraseña de prueba, marca el correo como confirmado y crea el perfil con su UUID y su nombre de usuario. Repite para un segundo terapeuta de prueba.

```sql
insert into public.profiles (id, username, display_name, role)
values ('00000000-0000-0000-0000-000000000001', 'terapeuta_demo', 'Terapeuta de prueba', 'therapist');
```

4. Indica en `config.js` la URL del proyecto sin barra final y la clave **Publishable**. Mantén las claves secretas en el entorno de la función. Entra al panel de terapeuta con el nombre de usuario, crea dos pacientes ficticios y establece una contraseña temporal para cada uno.
5. Comprueba con cuentas distintas el cambio obligatorio de contraseña y que el paciente vea su diario. Comprueba que cada terapeuta vea sus asignaciones y que las operaciones de alta o baja estén reservadas a terapeutas. Al desactivar, comprueba tanto con una sesión previa del paciente como con un nuevo intento de acceso que sus datos quedan inaccesibles desde su cuenta y que el terapeuta conserva el historial.

En el panel se puede desactivar el acceso del paciente. La tabla de asignaciones mantiene un terapeuta responsable por paciente. La cuenta y el historial se conservan.

## GitHub Pages

Conserva las carpetas `paciente/` y `terapeuta/` al subir los archivos del sitio. En **Settings → Pages**, elige **Deploy from a branch**, selecciona `main` y `/(root)`. La portada enlaza a los accesos independientes `paciente/` y `terapeuta/`. Cada acceso comprueba que la cuenta tenga el perfil correspondiente.

GitHub Pages sirve la interfaz. Las cuentas y las anotaciones residen en Supabase. Los usuarios vuelven a iniciar sesión al recargar la página o cuando caduca la sesión. La administración de usuarios se realiza actualmente desde el panel de Supabase.

Antes de cargar datos reales, el responsable del tratamiento debe validar el alojamiento, las condiciones del proveedor y los accesos. Prueba primero con cuentas ficticias.
