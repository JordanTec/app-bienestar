# App Bienestar

Web de seguimiento de la ansiedad con un diario de ansiedad del 1 al 5 para el paciente y un panel de lectura para el terapeuta. La demostración contiene personas y entradas ficticias. Los cambios de prueba se conservan en la misma pestaña y se pueden consultar desde ambos accesos de esa pestaña.

## Demostración

Dentro de esta carpeta, ejecuta `python3 -m http.server 8000` y abre <http://localhost:8000>. Abre **Acceso de pacientes** y guarda una nota ficticia. En la misma pestaña, abre **Acceso de terapeutas** y pulsa **Ver informe** para verla. Solo al pedir el informe se muestran el historial y el gráfico de los últimos 7, 30 o 90 días, en ambos perfiles.

## Activación del almacenamiento en línea

1. Crea un proyecto Supabase dedicado a Bienestar y ejecuta `supabase.sql` una sola vez en SQL Editor. Desactiva el registro público de usuarios en Authentication.
2. Crea en Authentication un usuario de prueba por perfil. Copia sus identificadores y utiliza SQL Editor para asignar el nombre, el perfil y la relación. Sustituye los identificadores de ejemplo por los UUID de las cuentas correspondientes.
3. En `config.js`, indica la URL del proyecto sin barra final y la clave **Publishable**. La clave de administración o `service_role` debe permanecer exclusivamente en el entorno de administración.

```sql
insert into public.profiles (id, display_name, role)
values
  ('00000000-0000-0000-0000-000000000001', 'Paciente de prueba', 'patient'),
  ('00000000-0000-0000-0000-000000000002', 'Terapeuta de prueba', 'therapist');

insert into public.care_links (therapist_id, patient_id)
values ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001');
```

El administrador puede revocar el acceso del terapeuta eliminando la asignación en `care_links`. Verifica con dos pacientes y dos terapeutas que cada cuenta solo pueda consultar sus registros o los de sus pacientes asignados. Comprueba también que un terapeuta no pueda guardar entradas de un paciente y que sin autenticar no se puedan leer las tablas.

## GitHub Pages

Conserva las carpetas `paciente/` y `terapeuta/` al subir los archivos del sitio. En **Settings → Pages**, elige **Deploy from a branch**, selecciona `main` y `/(root)`. La portada enlaza a los accesos independientes `paciente/` y `terapeuta/`. Cada acceso comprueba que la cuenta tenga el perfil correspondiente.

GitHub Pages sirve la interfaz. Las cuentas y las anotaciones residen en Supabase. Los usuarios vuelven a iniciar sesión al recargar la página o cuando caduca la sesión. La administración de usuarios se realiza actualmente desde el panel de Supabase.

Antes de cargar datos reales, el responsable del tratamiento debe validar el alojamiento, las condiciones del proveedor y los accesos. Prueba primero con cuentas ficticias.
