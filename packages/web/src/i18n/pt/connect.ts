import type { Messages } from "..";

export default {
	title: "Integrações",
	connect: "Ligar",
	reconnect: "Voltar a ligar",
	connecting: "A ligar…",
	unofficial: "Não oficial",
	enterGarminEmail: "Introduz o teu e-mail da Garmin",
	enterPassword: "Introduz a tua palavra-passe",
	importsHistory:
		"Importamos o teu histórico mês a mês, a começar pelo mais recente, até chegarmos a um ano sem nada. Tudo acontece em segundo plano.",
	describe: {
		withings: "Balanças inteligentes, tensiómetros e sensores de sono",
		garmin: "Relógios inteligentes e pulseiras de atividade com GPS",
		whoop:
			"Métricas diárias e sono, a partir de uma exportação. Também funciona com o NOOP",
	},
	garmin: {
		connectTitle: "Ligar a Garmin",
		reconnectTitle: "Voltar a ligar a Garmin",
		connectAbout:
			"Introduz as tuas credenciais do Garmin Connect para sincronizares os teus dados.",
		reconnectAbout:
			"Inicia sessão outra vez, por exemplo depois de mudares a palavra-passe da Garmin. Usa a mesma conta Garmin.",
		unofficialAbout:
			"A ligação usa o teu próprio início de sessão na Garmin, através da biblioteca comunitária garminconnect e não de uma API oficial, por isso pode deixar de funcionar quando a Garmin muda alguma coisa. <a>Saber mais</a>",
		email: "E-mail",
		emailExample: "o-teu@email.com",
		password: "Palavra-passe",
		keepsData:
			"Os teus dados mantêm-se, e o que falta é importado em segundo plano.",
	},
	whoop: {
		import: "Importar",
		importAgain: "Importar de novo",
		importing: "A importar…",
		title: "Importar uma exportação da WHOOP",
		about:
			"Métricas diárias (recuperação, esforço, VFC, frequência cardíaca em repouso, temperatura da pele) e sono, a partir da exportação da WHOOP ou da do NOOP.",
		fromWhoop:
			"App da WHOOP: «App Settings», «Data Export». A WHOOP envia por e-mail um link para um zip.",
		fromNoop: "NOOP: «Settings», «Backup & restore», «Export CSV».",
		upload:
			"Carrega o zip tal como está. Podes voltar a importar sem risco: os dias são atualizados, nunca duplicados. Os treinos e o diário não são importados. <a>Saber mais</a>",
		file: "Exportação (.zip)",
		done: "Concluído",
		imported:
			"Importação concluída: {days, plural, one {# dia} other {# dias}} e {sleeps, plural, one {# noite} other {# noites}}",
		period: "De {from} a {to}",
		periodNoop: "De {from} a {to}, do NOOP",
		skipped: "Linhas ignoradas ({count, number}): {reason}",
		reasons: {
			cycleNoDate: "ciclo sem data legível",
			cycleSameDay: "outro ciclo já abrange esse dia",
			cycleEmpty: "ciclo sem valores (ainda sem pontuação)",
			nap: "sesta (só o sono principal conta como noite)",
			sleepNoTimes: "sono sem horas legíveis",
			sleepBackwards: "sono que acaba antes de começar",
			sleepNoStages: "sono sem duração das fases",
			sleepShorter: "o mais curto de dois sonos no mesmo dia",
			keptGarmin: "noite já guardada a partir da Garmin",
		},
	},
	history: {
		label: "Histórico",
		note: "Mês a mês, a começar pelo mais recente, até um ano sem nada.",
		start: "Importar histórico",
		queued: "Importação em espera",
		running:
			"A importar · {n, plural, one {# medição} other {# medições}} até agora",
		runningMonth:
			"A importar {month} · {n, plural, one {# medição} other {# medições}} até agora",
		done: "Histórico importado · {n, plural, one {# medição} other {# medições}}",
		doneOn:
			"Histórico importado · {n, plural, one {# medição} other {# medições}} · concluído em {date}",
		stopped: "Importação interrompida: {error}",
		stoppedUnknown: "Importação interrompida: erro desconhecido",
	},
	notSetUp: {
		withingsTitle: "A Withings não está configurada aqui",
		withingsAction: "Configurar a Withings",
		withingsAbout:
			"Traz o peso, a tensão arterial e o sono dos dispositivos Withings. Pede a quem administra este Tillia que a configure.",
		garminTitle: "A Garmin não está configurada aqui",
		garminAction: "Configurar a Garmin",
		garminAbout:
			"Traz os treinos, o sono e os dados cardíacos de um relógio Garmin. Pede a quem administra este Tillia que a ative.",
	},
	list: {
		connected: "Ligadas",
		empty: "Nenhuma integração ligada",
		add: "Adicionar uma fonte",
	},
	detail: {
		unknown: "O Tillia não tem nenhuma fonte chamada {vendor}.",
		status: "Estado",
		connected: "Data de ligação",
		lastSynced: "Última sincronização",
		lastNewData: "Últimos dados novos",
		noneYet: "Ainda nenhuns",
		export: "Exportação",
		newerExport: "Carregar uma exportação mais recente",
		reconnect: "Voltar a ligar a {name}",
		reconnectNote:
			"Inicia sessão outra vez e mantém tudo o que veio da {name}.",
		remove: "Remover a {name}",
		removeNote: "Elimina tudo o que veio da {name}.",
		removeConfirm: "Remover a {name}? Todos os seus dados são eliminados.",
	},
	sync: {
		needsReconnecting: "É preciso voltar a ligar",
		failing: "Sincronização a falhar",
		nameNeedsReconnecting: "É preciso voltar a ligar a {name}",
		nameFailing: "A sincronização da {name} está a falhar",
		notYet: "Ainda sem sincronização",
		lastSynced: "Última sincronização: {when}",
		lastNewData: "Últimos dados novos: {when}",
		failingSince: "A falhar desde {when}",
		thenLastSynced: "última sincronização: {when}",
		thenLastTried: "última tentativa: {when}",
		today: "hoje, {time}",
		sinceToday: "hoje, {time}",
		sinceDate: "{date}",
		noDataSince: "Sem dados novos desde {since}",
		keepsTrying: "Desde {since}. O Tillia continua a tentar.",
	},
	alerts: {
		title: "Alertas de sincronização",
		about:
			"Uma mensagem pelo ntfy quando uma sincronização continua a falhar (ao fim de 24 horas) e outra quando volta a funcionar. Nunca contêm dados de saúde.",
		notSetUpTitle: "Os alertas de sincronização não estão configurados aqui",
		notSetUpAction: "Configurar notificações",
		notSetUpAbout:
			"Pede a quem administra este Tillia que configure um servidor de notificações.",
		loadFailed:
			"Não foi possível carregar as definições dos alertas. Tenta novamente daqui a pouco.",
		topicRule: "Usa de 1 a 64 letras, algarismos, - ou _",
		subscribe: "Subscreve na app ntfy, neste servidor: <b>{server}</b>",
		topicSaved: "Tópico guardado",
		sendTest: "Enviar notificação de teste",
		changeTopic: "Mudar de tópico",
		remove: "Remover",
		sent: "Enviado. Vê na tua app ntfy.",
		topic: "Tópico do ntfy",
		topicHint:
			"Quem souber o tópico pode ler as mensagens, por isso usa um longo e aleatório. O Tillia não volta a mostrá-lo.",
		saving: "A guardar…",
	},
	drawer: {
		import: "Importar",
		question: "O que queres adicionar?",
		back: "Voltar a Importar",
		logDay: "Registar um dia",
		cycle: "Ciclo",
		cycleAbout: "Temperatura, fluxo, muco cervical, teste de LH",
	},
	errors: {
		delete: "Não foi possível remover a integração",
		connect: "Não foi possível ligar",
		withings: "Não foi possível ligar a Withings",
		garmin: "Não foi possível ligar a Garmin",
		startImport: "Não foi possível começar a importação",
		saveTopic: "Não foi possível guardar o tópico",
		removeTopic: "Não foi possível remover o tópico",
		sendTest: "Não foi possível enviar o teste",
	},
	onboarding: {
		step: "{n, number} de {total, number}",
		continue: "Continuar",
		finish: "Ir para o Início",
		skip: "Saltar por agora",
		optional: "Opcional",
		saveFailed:
			"Não foi possível guardar. Confirma que consegues aceder ao {app} e tenta novamente.",
		questions: {
			name: "Como te chamas?",
			birth: "Quando nasceste?",
			sex: "Qual é o teu sexo?",
			body: "O teu peso e a tua altura",
			integrations: "Que integrações queres usar?",
		},
		name: "Nome",
		nameMissing: "Diz-nos como te chamas",
		birthDate: "Data de nascimento",
		birthDateHint: "Alguns intervalos de referência dependem da tua idade.",
		birthDateMissing: "Escolhe a tua data de nascimento",
		birthDateFuture: "Essa data está no futuro",
		sex: "Sexo",
		sexHint:
			"Serve para os intervalos de referência, como o da gordura corporal, e para acompanhar o ciclo.",
		sexMissing: "Escolhe uma opção",
		weight: "Peso",
		weightRange: "O peso deve estar entre {min, number} e {max, number} kg",
		height: "Altura",
		heightRange: "A altura deve estar entre {min, number} e {max, number} cm",
		garminNote: "Treinos, sono e dados cardíacos",
		withingsNote: "Peso, tensão arterial e sono",
		whoopNote:
			"Recuperação, esforço e sono, a partir de uma exportação. Também funciona com o NOOP",
		connected: "Ligada",
		notListed: "Outra integração",
		notListedExample: "Oura, Apple Health, Polar…",
		notListedHint:
			"Só para sabermos o que as pessoas querem; ainda nada é guardado.",
		notListedMissing: "Qual?",
		notListedLong: "No máximo 120 caracteres",
		alreadyListed: "{name} já está na lista acima",
		noopListed: "A WHOOP aceita exportações do NOOP e já está na lista acima",
		removeRequest: "Remover",
		connectName: "Ligar a {name}",
		connecting: "A ligar…",
		garminAbout:
			"Inicia sessão com a tua conta Garmin Connect. Os dados de acesso ficam encriptados neste servidor.",
		garminEmail: "E-mail da Garmin",
		garminPassword: "Palavra-passe da Garmin",
		withingsAbout:
			"Inicias sessão no site da Withings e voltas logo para aqui.",
		withingsContinue: "Continuar para a Withings",
		whoopAbout:
			"Exporta os teus dados na app da WHOOP («App Settings», «Data Export») ou no NOOP («Settings», «Backup & restore», «Export CSV») e escolhe o zip tal como está.",
		whoopChoose: "Escolher uma exportação da WHOOP ou do NOOP (.zip)",
		whoopImporting: "A importar a exportação…",
	},
} satisfies Messages["connect"];
