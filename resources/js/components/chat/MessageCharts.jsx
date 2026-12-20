import { shownCharts } from '../../utils/charts.js';
import Chart from '../common/charts/Chart.jsx';

/** The charts that go with a reply. */
export default function MessageCharts({ toolCalls }) {
	return shownCharts(toolCalls).map((chart, index) => <Chart key={index} chart={chart} />);
}
