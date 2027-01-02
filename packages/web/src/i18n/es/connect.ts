import type { Messages } from "..";

export default {
	title: "Integraciones",
	connect: "Conectar",
	reconnect: "Volver a conectar",
	connecting: "Conectando…",
	unofficial: "No oficial",
	enterGarminEmail: "Escribe tu correo de Garmin",
	enterPassword: "Escribe tu contraseña",
	importsHistory:
		"Importamos tu historial mes a mes, empezando por lo más reciente, hasta llegar a un año sin ningún dato. Se hace en segundo plano.",
	describe: {
		withings: "Básculas inteligentes, tensiómetros y sensores de sueño",
		garmin: "Relojes inteligentes y pulseras de actividad con GPS",
		whoop:
			"Datos diarios y sueño a partir de una exportación. También funciona con NOOP",
	},
	garmin: {
		connectTitle: "Conectar Garmin",
		reconnectTitle: "Volver a conectar Garmin",
		connectAbout:
			"Escribe tu correo y contraseña de Garmin Connect para sincronizar tus datos.",
		reconnectAbout:
			"Inicia sesión de nuevo, por ejemplo si has cambiado la contraseña de Garmin. Usa la misma cuenta de Garmin.",
		unofficialAbout:
			"Se conecta con tu propia cuenta de Garmin mediante la biblioteca comunitaria garminconnect, no con una API oficial, así que puede dejar de funcionar cuando Garmin cambie algo. <a>Más información</a>",
		email: "Correo",
		emailExample: "tu@correo.com",
		password: "Contraseña",
		keepsData:
			"Tus datos se conservan e importamos lo que falte en segundo plano.",
	},
	whoop: {
		import: "Importar",
		importAgain: "Importar de nuevo",
		importing: "Importando…",
		title: "Importar una exportación de WHOOP",
		about:
			"Datos diarios (recuperación, esfuerzo, VFC, frecuencia cardíaca en reposo, temperatura de la piel) y sueño, de la exportación de WHOOP o de la de NOOP.",
		fromWhoop:
			"App de WHOOP: «App Settings», «Data Export». WHOOP envía por correo un enlace a un zip.",
		fromNoop: "NOOP: «Settings», «Backup & restore», «Export CSV».",
		upload:
			"Sube el zip tal cual. Puedes volver a importar sin problema: los días se actualizan, nunca se duplican. Los entrenamientos y el diario no se importan. <a>Más información</a>",
		file: "Exportación (.zip)",
		done: "Listo",
		imported:
			"Importación terminada: {days, plural, one {# día} other {# días}} y {sleeps, plural, one {# noche} other {# noches}}",
		period: "Del {from} al {to}",
		periodNoop: "Del {from} al {to}, de NOOP",
		skipped: "Filas omitidas ({count, number}): {reason}",
		reasons: {
			cycleNoDate: "ciclo sin una fecha legible",
			cycleSameDay: "otro ciclo ya cubre ese día",
			cycleEmpty: "ciclo sin valores (aún sin puntuar)",
			nap: "siesta (solo el sueño principal cuenta como noche)",
			sleepNoTimes: "sueño sin horas legibles",
			sleepBackwards: "sueño que termina antes de empezar",
			sleepNoStages: "sueño sin la duración de las fases",
			sleepShorter: "el más corto de dos registros de sueño del mismo día",
			keptGarmin: "noche ya guardada desde Garmin",
		},
	},
	history: {
		label: "Historial",
		note: "Mes a mes, empezando por lo más reciente, hasta un año sin ningún dato.",
		start: "Importar historial",
		queued: "Importación en cola",
		running:
			"Importando · {n, plural, one {# medición} other {# mediciones}} hasta ahora",
		runningMonth:
			"Importando {month} · {n, plural, one {# medición} other {# mediciones}} hasta ahora",
		done: "Historial importado · {n, plural, one {# medición} other {# mediciones}}",
		doneOn:
			"Historial importado · {n, plural, one {# medición} other {# mediciones}} · terminado el {date}",
		stopped: "Importación interrumpida: {error}",
		stoppedUnknown: "Importación interrumpida: error desconocido",
	},
	notSetUp: {
		withingsTitle: "Withings no está configurado aquí",
		withingsAction: "Configurar Withings",
		withingsAbout:
			"Aporta el peso, la presión arterial y el sueño de los dispositivos Withings. Pide a quien administra este Tillia que lo configure.",
		garminTitle: "Garmin no está configurado aquí",
		garminAction: "Configurar Garmin",
		garminAbout:
			"Aporta los entrenamientos, el sueño y los datos cardíacos de un reloj Garmin. Pide a quien administra este Tillia que lo active.",
	},
	list: {
		connected: "Conectadas",
		empty: "No hay integraciones conectadas",
		add: "Añadir una fuente",
	},
	detail: {
		unknown: "Tillia no tiene ninguna fuente llamada {vendor}.",
		status: "Estado",
		connected: "Conexión",
		lastSynced: "Última sincronización",
		lastNewData: "Últimos datos",
		noneYet: "Aún ninguno",
		export: "Exportación",
		newerExport: "Subir una más reciente",
		reconnect: "Volver a conectar {name}",
		reconnectNote:
			"Inicia sesión de nuevo y conserva todo lo que vino de {name}.",
		remove: "Quitar {name}",
		removeNote: "Elimina todo lo que vino de {name}.",
		removeConfirm: "¿Quitar {name}? Se eliminarán todos sus datos.",
	},
	sync: {
		needsReconnecting: "Hay que volver a conectar",
		failing: "Falla la sincronización",
		nameNeedsReconnecting: "Hay que volver a conectar {name}",
		nameFailing: "Falla la sincronización de {name}",
		notYet: "Aún sin sincronizar",
		lastSynced: "Última sincronización: {when}",
		lastNewData: "Últimos datos: {when}",
		failingSince: "Primer fallo: {when}",
		thenLastSynced: "última sincronización: {when}",
		thenLastTried: "último intento: {when}",
		today: "hoy, {time}",
		sinceToday: "hoy, {time}",
		sinceDate: "el {date}",
		noDataSince: "Sin datos nuevos desde {since}",
		keepsTrying: "Desde {since}. Tillia lo sigue intentando.",
	},
	alerts: {
		title: "Avisos de sincronización",
		about:
			"Un mensaje por ntfy cuando una sincronización lleva más de 24 horas fallando y otro cuando vuelve a funcionar. Nunca contienen datos de salud.",
		notSetUpTitle: "Los avisos de sincronización no están configurados aquí",
		notSetUpAction: "Configurar las notificaciones",
		notSetUpAbout:
			"Pide a quien administra este Tillia que configure un servidor de notificaciones.",
		loadFailed:
			"No se han podido cargar los ajustes de los avisos. Inténtalo de nuevo en un momento.",
		topicRule: "Usa de 1 a 64 letras, números, - o _",
		subscribe: "Suscríbete en la app ntfy, en este servidor: <b>{server}</b>",
		topicSaved: "Tema guardado",
		sendTest: "Enviar notificación de prueba",
		changeTopic: "Cambiar tema",
		remove: "Quitar",
		sent: "Enviada. Mira tu app ntfy.",
		topic: "Tema de ntfy",
		topicHint:
			"Cualquiera que conozca el tema puede leer los mensajes, así que usa uno largo y aleatorio. Tillia no volverá a mostrarlo.",
		saving: "Guardando…",
	},
	drawer: {
		import: "Importar",
		question: "¿Qué quieres añadir?",
		back: "Volver a Importar",
		logDay: "Registrar un día",
		cycle: "Ciclo",
		cycleAbout: "Temperatura, flujo, moco cervical, test de LH",
	},
	errors: {
		delete: "No se ha podido quitar la integración",
		connect: "No se ha podido conectar",
		withings: "No se ha podido conectar Withings",
		garmin: "No se ha podido conectar Garmin",
		startImport: "No se ha podido importar",
		saveTopic: "No se ha podido guardar el tema",
		removeTopic: "No se ha podido quitar el tema",
		sendTest: "No se ha podido enviar la prueba",
	},
	onboarding: {
		step: "{n, number} de {total, number}",
		continue: "Continuar",
		finish: "Ir a Inicio",
		skip: "Omitir por ahora",
		optional: "Opcional",
		saveFailed:
			"No se ha podido guardar. Comprueba que puedes acceder a {app} e inténtalo de nuevo.",
		questions: {
			name: "¿Cómo quieres que te llamemos?",
			birth: "¿Cuándo naciste?",
			sex: "¿Cuál es tu sexo?",
			body: "Tu peso y tu altura",
			integrations: "¿Qué integraciones quieres usar?",
			usage: "¿Quieres ayudar a mejorar Tillia?",
		},
		name: "Nombre",
		nameMissing: "Dinos cómo llamarte",
		birthDate: "Fecha de nacimiento",
		birthDateHint: "Algunos rangos de referencia dependen de tu edad.",
		birthDateMissing: "Elige tu fecha de nacimiento",
		birthDateFuture: "Esa fecha es futura",
		sex: "Sexo",
		sexHint:
			"Se usa para los rangos de referencia, como la grasa corporal, y para el seguimiento del ciclo.",
		sexMissing: "Elige una opción",
		weight: "Peso",
		weightRange: "El peso debe estar entre {min, number} y {max, number} kg",
		height: "Altura",
		heightRange: "La altura debe estar entre {min, number} y {max, number} cm",
		garminNote: "Entrenamientos, sueño y datos cardíacos",
		withingsNote: "Peso, presión arterial y sueño",
		whoopNote:
			"Recuperación, esfuerzo y sueño a partir de una exportación. También funciona con NOOP",
		connected: "Conectado",
		notListed: "Otra integración",
		notListedExample: "Oura, Apple Health, Polar…",
		notListedHint: "Solo para saber qué se pide más; aún no se guarda nada.",
		notListedMissing: "¿Cuál?",
		notListedLong: "Como máximo, 120 caracteres",
		alreadyListed: "{name} ya está en la lista de arriba",
		noopListed:
			"WHOOP acepta exportaciones de NOOP y ya está en la lista de arriba",
		removeRequest: "Quitar",
		usageAbout:
			"Si aceptas, este servidor envía a tillia.dev un informe diario: su versión y tipo de procesador, cuántos miembros tiene aproximadamente, qué funciones se usan y qué integraciones están conectadas, con un identificador aleatorio. Nunca datos de salud, nombres ni direcciones.",
		usageDocs: "Qué envía exactamente",
		usageYes: "Sí, enviar el informe",
		usageNo: "No, no enviarlo",
		usageHint:
			"Puedes cambiarlo en Ajustes, en «Información y comentarios». Si allí dices que no, también se borra lo que se ha enviado.",
		usageMissing: "Elige una opción",
		connectName: "Conectar {name}",
		connecting: "Conectando…",
		garminAbout:
			"Inicia sesión con tu cuenta de Garmin Connect. Se guarda cifrada en este servidor.",
		garminEmail: "Correo de Garmin",
		garminPassword: "Contraseña de Garmin",
		withingsAbout:
			"Iniciarás sesión en la web de Withings y volverás directamente aquí.",
		withingsContinue: "Continuar a Withings",
		whoopAbout:
			"Exporta tus datos desde la app de WHOOP («App Settings», «Data Export») o desde NOOP («Settings», «Backup & restore», «Export CSV») y elige el zip tal cual.",
		whoopChoose: "Elegir una exportación de WHOOP o NOOP (.zip)",
		whoopImporting: "Importando la exportación…",
	},
} satisfies Messages["connect"];
