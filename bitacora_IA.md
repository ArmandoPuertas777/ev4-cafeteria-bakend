primer prompt [IA] Configuración inicial del proyecto Django con la estructura base de Cafetería Fiores (backend/proyecto/cafeteria y cafeteria_app), incluyendo la configuración base en settings.py para el uso de variables de entorno, la preparación para Django REST Framework, y la organización limpia del directorio para comenzar con el desarrollo de la API.

segundo prompt [IA] Configura los modelos de base de datos para la aplicación cafeteria_app de Cafetería Fiores: Category (nombre, descripción) y Product (código con formato CAF-000, nombre, descripción, precio entre 100 y 20000, stock no negativo, categoría y disponibilidad booleana). Configura Django REST Framework en settings.py con paginación de 10 elementos por página y prepara la lectura de la configuración sensible y base de datos mediante variables de entorno usando python-decouple. 
comentario: la ia se equivoco en el apartado de los precios, como precio minimo puso 10 y lo corregi a 100, y el precio maximo lo dejo en 50000 y lo modifique a 20000.

tercer prompt [IA] Configura Django REST Framework para utilizar SimpleJWT en /api/auth/login/ y /api/auth/refresh/, además de crear el endpoint /api/me/ que devuelva el usuario conectado y su rol. Implementa los serializers, viewsets y rutas RESTful para Category y Product bajo el prefijo /api/, asegurando las validaciones de precio, stock y código CAF-000, junto con la paginación de 10 elementos por página. 
comentario: comentario: la ia olvidó añadir la clase de permisos en el endpoint /api/me/ y lo corregí agregando IsAuthenticated manualmente.

cuarto prompt [IA] Implementa los modelos, serializers y viewsets para Pedido y DetallePedido, asegurando el control de acceso por roles (cliente solo ve y crea sus pedidos, encargado gestiona y avanza estados), las reglas de negocio de los pedidos (horario 08:00 a 18:00, anticipación de 20 min, máximo 10 unidades, descuento de stock y estado Pendiente con opción de cancelación y reposición de stock). 
comentario: la ia calculó mal la validación de los 20 minutos de anticipación para la hora de retiro en los pedidos, y lo corregí ajustando la validación del serializer usando timezone.now() con timedelta.

quinto prompt [IA] Crea un comando de administración en Django para cargar datos de prueba iniciales: 4 categorías, 20 productos (con algunos sin stock y no disponibles), 1 usuario encargado y 2 usuarios clientes. 
comentario: la ia creó los datos de prueba sin asignar contraseñas cifradas a los usuarios (usó .save() plano en lugar de set_password()), y lo corregí iterando y aplicando make_password para que los logins con JWT funcionen correctamente.

sexto prompt [IA] Configura la aplicación React con Vite para la autenticación: pantalla de login con manejo de errores, interceptores para inyectar y renovar el token JWT automáticamente, y rutas protegidas con validación de rol (cliente y encargado). 
comentario: la ia configuró la redirección del login sin evaluar la expiración del token, y lo corregí añadiendo un interceptor en Axios para atrapar el error 401 y redirigir al login automáticamente.

séptimo prompt [IA] Implementa las interfaces en React para el Cliente (catálogo con buscador, filtros, precios formateados, carrito de compras, historial y cancelación de pedidos) y para el Encargado (CRUD de productos con visualización de errores por campo de la API y panel de control para avanzar el estado de los pedidos del día). 
comentario: la ia no formateó correctamente los precios en pesos chilenos con separador de miles en el componente del carrito, y lo corregí aplicando la función toLocaleString('es-CL').

[IA] Prepara la configuración de producción para el back end y front end (archivos de despliegue, requirements.txt, whitenoise o estáticos), y redacta el README.md completo.

noveno prompt Crea un archivo build.sh en la raíz de tu back end (al mismo nivel que manage.py) para que Render instale las dependencias, aplique las migraciones y cargue tus datos automáticamente en el despliegue.

decimo prompt React, asegúrate de que la URL base de tus peticiones (Axios o Fetch) apunte a la variable de entorno para producción, por ejemplo, creando un archivo .env.production en el front end.

onceavo prompt cambia el codigo completo de cargar datos de prueba para que los usuarios y contraseña esten escritas en el archivo .py

