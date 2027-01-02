import type { Messages } from ".";

export default {
	auth: {
		signIn: "Iniciar sesión",
		tryAgain: "Reintentar",
		notSignedIn: "No has iniciado sesión",
		badToken: "Token no válido o caducado",
		sendToken: "Envía un token de acceso (bearer)",
		crossOrigin: "Petición rechazada: viene de otro sitio",
		ownerOnly: "Solo puede hacerlo la cuenta titular",
		tooMany: "Demasiados intentos. Inténtalo de nuevo más tarde.",
		emailAndPassword: "Escribe el correo y la contraseña",
		wrongPassword: "Correo o contraseña incorrectos",
		inviteGone:
			"Este enlace de invitación ya se ha usado, ha caducado o se ha retirado.",
		yourName: "Escribe tu nombre",
		weakPassword: "Una contraseña de al menos {min, number} caracteres",
		taken: "{email} ya tiene una cuenta",
		providerDown:
			"No se puede acceder a {name}. Inténtalo de nuevo en un momento.",
		expired: "Este inicio de sesión ha caducado. Vuelve a empezar.",
		refused: "{name} ha rechazado el inicio de sesión ({error}).",
		unverified:
			"No se ha podido verificar la respuesta de {name}. Vuelve a empezar.",
		unknownApp: "Esta app no está registrada en Tillia.",
		unknownAddress:
			"Esta app ha pedido enviarte a una dirección que no tiene registrada.",
		cantAllow: "Esta solicitud no se puede permitir",
	},
	errors: {
		notFound: "No encontrado",
		tooLarge: "El archivo supera los 10 MB",
	},
	members: {
		email: "Escribe una dirección de correo",
		noInvite: "Esa invitación ya no está abierta",
		notYourself: "La cuenta titular no se puede quitar a sí misma",
		noMember: "Ese miembro no existe",
	},
	integrations: {
		notFound: "Integración no encontrada",
		whoopNotSynced: "WHOOP se importa desde una exportación, no se sincroniza",
		garminRefused:
			"Garmin ha rechazado el inicio de sesión: comprueba el correo y la contraseña",
		garminDown:
			"No se ha podido acceder a Garmin o está limitando los inicios de sesión. Inténtalo de nuevo más tarde.",
		garminUnavailable: "Garmin no está disponible en este servidor",
		notSaved: "No se ha podido guardar la integración",
	},
	whoop: {
		sendFile: "Envía el zip de la exportación como `file`",
		empty:
			"La exportación no tiene días puntuados ni registros de sueño que importar",
		fileTooLarge: "{file} es demasiado grande para ser una exportación",
		notZip:
			"Ese archivo no es un zip: sube el .zip de la exportación tal como lo descargaste",
		notEnglish:
			"{file} no tiene las columnas de WHOOP (falta «Cycle start time»): solo se pueden leer las exportaciones en inglés",
		notExport:
			"No hay {cycles} ni {sleeps} en este zip: ¿es la exportación de datos de WHOOP o de NOOP?",
	},
	documents: {
		heic: "Las fotos HEIC no se pueden leer: exporta la foto como JPEG",
		type: "Solo se pueden subir archivos PDF, JPEG, PNG o WebP",
		duplicate: "Este documento ya está añadido",
		unknownMarker: "No se puede asignar a ese marcador",
		busy: "Ya se está leyendo",
	},
	reader: {
		none: "No hay ningún servicio de lectura configurado",
		unreachable: "No se puede acceder al servicio de lectura ({reason})",
		busy: "El servicio de lectura está ocupado: inténtalo de nuevo más tarde",
		status: "El servicio de lectura ha respondido {status, number}",
		statusWhy: "El servicio de lectura ha respondido {status, number}: {why}",
		notJson: "La respuesta no era JSON",
		notReading: "La respuesta no era una lectura del documento",
	},
	notifications: {
		noServer: "Este Tillia no tiene un servidor de notificaciones configurado",
		badTopic: "Un tema tiene de 1 a 64 letras, números, - o _",
		noTopic: "Elige antes un tema",
		testTitle: "Notificación de prueba",
		testMessage: "Tillia puede avisarte aquí.",
		notConfigured: "No hay ningún servidor ntfy configurado",
		answered: "El servidor ntfy ha respondido {status, number}",
		unreachable: "No se ha podido acceder al servidor ntfy",
	},
	sync: {
		sign_in:
			"{name} ya no acepta el inicio de sesión guardado. Vuelve a conectarlo para reanudar la sincronización.",
		rate_limited:
			"{name} está limitando las peticiones. Tillia lo volverá a intentar en la próxima sincronización.",
		unavailable:
			"No se ha podido acceder a {name} o ha respondido con un error. Tillia lo volverá a intentar en la próxima sincronización.",
		incomplete:
			"No se han podido obtener algunos datos de {name}. Tillia lo volverá a intentar en la próxima sincronización.",
		not_set_up:
			"{name} ya no está configurado en este Tillia. Pregunta a quien lo administra.",
		unexpected:
			"La sincronización ha tenido un problema en Tillia. Quien lo administra puede ver los detalles en el registro del servidor.",
		needsReconnecting: "Hay que volver a conectar {name}",
		failing: "Falla la sincronización de {name}",
		recovered: "{name} vuelve a sincronizarse",
		recoveredMessage: "Ya están llegando datos nuevos.",
	},
	flags: {
		restingHr:
			"frecuencia cardíaca en reposo {rise, number} bpm por encima de lo habitual",
		hrv: "VFC un {drop, number} % por debajo de lo habitual",
		breathing:
			"frecuencia respiratoria {rise, number,::.0} resp/min por encima de lo habitual",
		load: "carga de entrenamiento semanal equivalente a {ratio, number,::.0} veces tu media de 4 semanas",
		hrvNights:
			"VFC por debajo de lo habitual en {below, number} de las últimas {nights, number} noches",
	},
	sleep: {
		noNight: "No hay sueño registrado para esa noche",
	},
	activities: {
		notFound: "Actividad no encontrada",
	},
} satisfies Messages;
