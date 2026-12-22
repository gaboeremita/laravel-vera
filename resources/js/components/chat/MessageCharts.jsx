import { shownCharts, unplacedCharts } from '../../utils/charts.js';
import Chart from '../common/charts/Chart.jsx';

/** The charts that go with a reply, except the ones it places itself. */
export default function MessageCharts({ content, toolCalls }) {
	return unplacedCharts(content, shownCharts(toolCalls)).map((chart, index) => <Chart key={index} chart={chart} />);
}
