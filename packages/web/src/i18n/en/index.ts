/**
 * What the app says, in British English: the source every other language
 * translates, one file per area. ICU messages, with whole sentences rather
 * than pieces to join: word order changes between languages.
 */
import account from "./account";
import common from "./common";
import connect from "./connect";
import design from "./design";
import exercise from "./exercise";
import home from "./home";
import lanes from "./lanes";
import metrics from "./metrics";
import records from "./records";

export default {
	common,
	account,
	connect,
	home,
	metrics,
	exercise,
	records,
	design,
	lanes,
};
