import { replyPieces } from '../../utils/charts.js';
import Chart from '../common/charts/Chart.jsx';
import Markdown from '../common/Markdown.jsx';

function PlacedChart({ chart }) {
	return chart
		? <div className="my-3"><Chart chart={chart} /></div>
		: <p className="text-fg-3 text-xs my-2">The chart that goes here is missing.</p>;
}

/** A reply with its formatting, and the charts of the conversation where it places them. */
export default function ReplyText({ content, charts }) {
	return replyPieces(content, charts).map((piece, index) => ('text' in piece ? <Markdown key={index}>{piece.text}</Markdown> : <PlacedChart key={index} chart={piece.chart} />));
}
