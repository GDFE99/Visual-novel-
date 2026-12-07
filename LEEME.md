# Estudio de novelas visuales

## Cómo arrancarlo
1. Instala Node.js (versión LTS) desde nodejs.org.
2. Abre una terminal dentro de esta carpeta.
3. Ejecuta `npm install` (solo la primera vez).
4. Ejecuta `npm run dev` y abre http://localhost:3000

## Cómo usarlo
1. Crea una historia (o prueba "El último tren").
2. En "Personajes" rellena la ficha y sube sus imágenes.
   Puedes analizar una expresión con IA para proponer el texto de "Apariencia"; revisa la propuesta antes de aplicarla. La imagen se envía a Google.
3. En "Fondos" sube los escenarios.
4. En "Escenas" escribe diálogos y decisiones.
5. Pulsa "Jugar".

Todo se guarda en tu navegador. Usa "Exportar" para tener copias de seguridad.
La pantalla principal permite continuar los autoguardados de las partidas normal y con IA.
Ambos modos también ofrecen autoguardado; la partida normal conserva sus ranuras manuales y
el modo IA cuenta con ranuras manuales propias.

## Estadísticas de la historia
En "Historia", puedes añadir estadísticas o pedir a Gemini que las proponga según la trama y el contexto.
Revisa y aplica la propuesta; los valores van de 0 a 100 y comienzan en 50 salvo que los cambies.
En "Escenas", asigna a cada decisión los cambios que produce. En el modo IA, Gemini propone cambios
según las acciones del jugador y los valores actuales. Al llegar una estadística a 100 se muestra un
aviso y la partida continúa; las estadísticas también forman parte del contexto de la IA.
En "Historia", puedes generar varios finales para el modo IA. Cada uno combina condiciones de
estadísticas y acciones o respuestas; Gemini cierra la partida cuando considera que el historial y
los valores actuales cumplen una de esas condiciones.
Los campos de texto del editor ofrecen "Proponer": revisa la sugerencia de Gemini y aplícala o descártala.

## Jugar con IA
Pulsa "Jugar con IA", pega tu clave de Google AI Studio y escribe. La clave se guarda solo en tu navegador
y la petición sale directamente de él: es para uso personal. Si publicas la app para otras personas,
mueve las llamadas a un servidor y no compartas tu clave.
Pulsa el retrato "Juegas como" para cambiar de personaje. Los personajes de "En esta conversación"
continúan el hilo compartido. "Conversaciones guardadas" retoma hilos anteriores; "Otras historias"
abre el hilo privado del personaje. Cada uno conserva su perspectiva y memoria, y no recibe turnos de
conversaciones en las que no participó.
La IA adapta sus respuestas al personaje elegido. En "Opciones", "Estado del personaje" muestra
condiciones narrativas que Gemini detecta y actualiza según los hechos (por ejemplo, cansancio o riesgo
de ser descubierto); se guardan con el hilo y cada personaje conserva su propio estado. El menú agrupa
las acciones principales y deja las herramientas menos frecuentes en secciones desplegables.
El reloj de la historia se establece según el contexto en la primera respuesta y avanza con las acciones.
Es compartido entre personajes e hilos de IA, y se conserva en las ranuras y autoguardados.
Si un personaje o el narrador afirma la hora actual, el reloj se ajusta a esa hora; menciones a citas,
planes o recuerdos no lo cambian.
Gemini también conserva las ubicaciones conocidas de cada personaje entre hilos; solo debe cambiarlas
cuando la narración establece que ese personaje se desplazó. En cada turno, la IA considera juntos
la acción, las estadísticas, los estados, las ubicaciones y la hora: sus efectos deben verse en la narración,
no solo en los indicadores. El tiempo puede cambiar los riesgos y las oportunidades de acuerdo con lo que
la historia haya establecido, y las sugerencias deben ajustarse a las consecuencias de la escena.
