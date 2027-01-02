import type { Messages } from ".";

export default {
	auth: {
		signIn: "Iniciar sessão",
		tryAgain: "Tentar novamente",
		notSignedIn: "Sem sessão iniciada",
		badToken: "Token inválido ou expirado",
		sendToken: "Envia um token de acesso (bearer)",
		crossOrigin: "Pedido de outro site recusado",
		ownerOnly: "Só quem administra este Tillia pode fazer isto",
		tooMany: "Demasiadas tentativas. Tenta novamente mais tarde.",
		emailAndPassword: "Indica o e-mail e a palavra-passe",
		wrongPassword: "E-mail ou palavra-passe incorretos",
		inviteGone: "Este link de convite já foi usado, expirou ou foi anulado.",
		yourName: "Indica o teu nome",
		weakPassword: "Uma palavra-passe com pelo menos {min, number} caracteres",
		taken: "{email} já tem uma conta",
		providerDown:
			"Não foi possível contactar {name}. Tenta novamente daqui a pouco.",
		expired: "Este início de sessão expirou. Começa de novo.",
		refused: "{name} não aceitou o início de sessão ({error}).",
		unverified:
			"Não foi possível verificar a resposta de {name}. Começa de novo.",
		unknownApp: "Esta app não está registada no Tillia.",
		unknownAddress:
			"Esta app pediu para te enviar para um endereço que não registou.",
		cantAllow: "Este pedido não pode ser autorizado",
	},
	errors: {
		notFound: "Não encontrado",
		tooLarge: "O ficheiro tem mais de 10 MB",
	},
	members: {
		email: "Indica um endereço de e-mail",
		noInvite: "Este convite já não está pendente",
		notYourself: "Quem administra este Tillia não pode remover a própria conta",
		noMember: "Este membro não existe",
	},
	integrations: {
		notFound: "Integração não encontrada",
		whoopNotSynced:
			"Os dados da WHOOP são importados de uma exportação, não sincronizados",
		garminRefused:
			"A Garmin recusou o início de sessão: confirma o e-mail e a palavra-passe",
		garminDown:
			"Não foi possível contactar a Garmin, ou está a limitar os inícios de sessão. Tenta novamente mais tarde.",
		garminUnavailable: "A Garmin não está disponível neste servidor",
		notSaved: "Não foi possível guardar a integração",
	},
	whoop: {
		sendFile: "Envia o zip da exportação em `file`",
		empty: "A exportação não tem dias nem sonos com pontuação para importar",
		fileTooLarge: "{file} é demasiado grande para ser uma exportação",
		notZip:
			"Esse ficheiro não é um zip: carrega o .zip da exportação tal como foi transferido",
		notEnglish:
			"{file} não tem as colunas da WHOOP (falta «Cycle start time»): só é possível ler exportações em inglês",
		notExport:
			"Não há {cycles} nem {sleeps} neste zip: é mesmo a exportação de dados da WHOOP ou do NOOP?",
	},
	documents: {
		heic: "Não é possível ler fotos HEIC: exporta a foto para JPEG",
		type: "Só é possível carregar ficheiros PDF, JPEG, PNG ou WebP",
		duplicate: "Este documento já foi carregado",
		unknownMarker: "Não é possível associar a este marcador",
		busy: "O documento já está a ser lido",
	},
	reader: {
		none: "Não há nenhum serviço de leitura configurado",
		unreachable: "Não foi possível contactar o serviço de leitura ({reason})",
		busy: "O serviço de leitura está ocupado: tenta novamente mais tarde",
		status: "O serviço de leitura respondeu {status, number}",
		statusWhy: "O serviço de leitura respondeu {status, number}: {why}",
		notJson: "A resposta não era JSON",
		notReading: "A resposta não era uma leitura do documento",
	},
	notifications: {
		noServer: "Este Tillia não tem um servidor de notificações configurado",
		badTopic: "Um tópico tem de 1 a 64 letras, algarismos, - ou _",
		noTopic: "Define primeiro um tópico",
		testTitle: "Notificação de teste",
		testMessage: "O Tillia consegue contactar-te aqui.",
		notConfigured: "Não há nenhum servidor ntfy configurado",
		answered: "O servidor ntfy respondeu {status, number}",
		unreachable: "Não foi possível contactar o servidor ntfy",
	},
	sync: {
		sign_in:
			"A {name} já não aceita o início de sessão guardado. Volta a ligá-la para retomar a sincronização.",
		rate_limited:
			"A {name} está a limitar os pedidos. O Tillia tenta novamente na próxima sincronização.",
		unavailable:
			"Não foi possível contactar a {name}, ou a resposta foi um erro. O Tillia tenta novamente na próxima sincronização.",
		incomplete:
			"Não foi possível obter alguns dados da {name}. O Tillia tenta novamente na próxima sincronização.",
		not_set_up:
			"A {name} já não está configurada neste Tillia. Fala com quem o administra.",
		unexpected:
			"A sincronização encontrou um problema no Tillia. Quem o administra pode ver os detalhes no registo do servidor.",
		needsReconnecting: "É preciso voltar a ligar a {name}",
		failing: "A sincronização da {name} está a falhar",
		recovered: "A {name} está novamente a sincronizar",
		recoveredMessage: "Os dados novos voltaram a chegar.",
	},
	flags: {
		restingHr:
			"frequência cardíaca em repouso {rise, number} bpm acima do habitual",
		hrv: "VFC {drop, number}% abaixo do habitual",
		breathing:
			"frequência respiratória {rise, number,::.0} resp/min acima do habitual",
		load: "carga de treino desta semana em {ratio, number,::.0}× a tua média de 4 semanas",
		hrvNights:
			"VFC abaixo do habitual em {below, number} das últimas {nights, number} noites",
	},
	sleep: {
		noNight: "Nenhum sono registado nessa noite",
	},
	activities: {
		notFound: "Atividade não encontrada",
	},
} satisfies Messages;
