import { angleBetween } from './angles.ts';
import { Ray, Vector3 } from 'three';
import type { Triangle } from 'three';
import type { GroundPoint, Point } from '../../../types/world.ts';
import { CHARACTER_RADIUS, MAX_DROP_HEIGHT, MAX_STEP_HEIGHT } from './collisionCheck.ts';
import type { WorldCollision } from './collisionCheck.ts';
import { getGroundHeight } from './groundHeight.ts';
import type { MapBounds } from '../map/worldMapProjection.ts';

const CELL_SIZE = 0.4;
const MIN_WALKABLE_NORMAL_Y = Math.cos(Math.PI / 4);
const SURFACE_MERGE_DISTANCE = 0.05;
const NEAREST_SEARCH_RINGS = 3;
const NEAREST_MAX_HEIGHT_DIFFERENCE = 1;
const APPROACH_RADIUS = 1.2;
const STANDING_RADIUS = 1.5;
const ISLAND_NODES = 30;
const LEVEL_TOLERANCE = 0.05;
const DROP_SEARCH_DEPTH = 3;
const WALL_MARGIN = 0.2;
const WALL_PENALTY = 0.8;
const SMOOTHING_MARGIN = WALL_MARGIN;
const SMOOTHING_LOOKAHEAD = 25;
const SIGHT_SAMPLE_SPACING = 0.25;
const DIRECTIONS: [x: number, z: number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
/** The two straight directions a diagonal one goes between, by its index. */
const DIAGONAL_PARTS: Record<number, [alongX: number, alongZ: number]> = { 4: [0, 2], 5: [0, 3], 6: [1, 2], 7: [1, 3] };
const REVERSE_DIRECTION = [1, 0, 3, 2, 7, 6, 5, 4];
const EDGE_UNKNOWN = 0;
const EDGE_OPEN = 1;
const EDGE_BLOCKED = 2;

interface GridOptions {
	bounds: MapBounds;
	minY: number;
	maxY: number;
	cellSize?: number;
}

/** The heights a grid probed, as they are kept between visits. */
export interface GridSnapshot {
	columns: number;
	rows: number;
	columnStart: Int32Array;
	heights: Float32Array;
}

/**
 * Walkable grid over the collision world: every column is probed with one
 * downward ray, and each surface a body fits on becomes a node. Links between
 * nodes are checked only when a route search needs them, then cached.
 */
export class NavigationGrid {
	readonly collisionWorld: WorldCollision;
	readonly cellSize: number;
	readonly minX: number;
	readonly minZ: number;
	readonly minY: number;
	readonly maxY: number;
	readonly columns: number;
	readonly rows: number;
	heights = new Float32Array(0);
	private readonly columnStart: Int32Array;
	private nodeColumn = new Int32Array(0);
	private edges = new Uint8Array(0);
	private wallPenalty = new Float32Array(0);
	private cost = new Float32Array(0);
	private cameFrom = new Int32Array(0);
	private closed = new Uint8Array(0);
	private probedHeights: number[] = [];
	private nextColumn = 0;
	private readonly failedNodes = new Set<number>();
	private readonly touched: number[] = [];
	private readonly heapNodes: number[] = [];
	private readonly heapScores: number[] = [];
	private readonly ray = new Ray(new Vector3(), new Vector3(0, -1, 0));
	private readonly hit = new Vector3();
	private readonly normal = new Vector3();
	private readonly triangles: Triangle[] = [];
	private readonly surfaces: number[] = [];
	private readonly probe = new Vector3();
	private readonly from = new Vector3();
	private readonly to = new Vector3();

	constructor(collisionWorld: WorldCollision, { bounds, minY, maxY, cellSize = CELL_SIZE }: GridOptions) {
		this.collisionWorld = collisionWorld;
		this.cellSize = cellSize;
		this.minX = bounds.minX;
		this.minZ = bounds.minZ;
		this.minY = minY;
		this.maxY = maxY;
		this.columns = Math.max(1, Math.ceil((bounds.maxX - bounds.minX) / cellSize) + 1);
		this.rows = Math.max(1, Math.ceil((bounds.maxZ - bounds.minZ) / cellSize) + 1);
		this.columnStart = new Int32Array(this.columns * this.rows + 1);
	}

	/** The first node of a column; the next column's is where this one's nodes end. */
	private startOf(column: number): number {
		return this.columnStart[column] ?? Number.NaN;
	}

	private columnOf(node: number): number {
		return this.nodeColumn[node] ?? Number.NaN;
	}

	private heightOf(node: number): number {
		return this.heights[node] ?? Number.NaN;
	}

	private costOf(node: number): number {
		return this.cost[node] ?? Number.NaN;
	}

	get isComplete(): boolean {
		return this.nextColumn >= this.columns * this.rows;
	}

	/** Whether any column found ground to stand on; a grid probed against emptied collision has none. */
	get hasGround(): boolean {
		return this.startOf(this.columns * this.rows) > 0;
	}

	/** The probed heights, for keeping between visits. */
	snapshot(): GridSnapshot {
		return { columns: this.columns, rows: this.rows, columnStart: this.columnStart.slice(), heights: this.heights.slice() };
	}

	/**
	 * Takes the heights probed on an earlier visit instead of probing again;
	 * false, and nothing changed, when they were probed for a different grid.
	 */
	restore(snapshot: GridSnapshot | null | undefined): boolean {
		const total = this.columns * this.rows;
		if (!snapshot || snapshot.columns !== this.columns || snapshot.rows !== this.rows) return false;
		if (snapshot.columnStart?.length !== total + 1 || snapshot.heights?.length !== snapshot.columnStart[total]) return false;
		if (snapshot.heights.length === 0) return false;
		this.columnStart.set(snapshot.columnStart);
		this.nextColumn = total;
		this.finish(Float32Array.from(snapshot.heights));
		return true;
	}

	/**
	 * Lays the probed heights out as nodes: each column's walkable surfaces,
	 * top first, are the nodes from columnStart[column] up to the next column's start.
	 */
	private finish(heights: Float32Array<ArrayBuffer>): void {
		this.heights = heights;
		const nodeCount = heights.length;
		this.nodeColumn = new Int32Array(nodeCount);
		for (let column = 0; column < this.columns * this.rows; column++) {
			this.nodeColumn.fill(column, this.startOf(column), this.startOf(column + 1));
		}
		this.edges = new Uint8Array(nodeCount * DIRECTIONS.length);
		this.wallPenalty = new Float32Array(nodeCount).fill(Number.NaN);
		this.cost = new Float32Array(nodeCount).fill(Number.POSITIVE_INFINITY);
		this.cameFrom = new Int32Array(nodeCount).fill(-1);
		this.closed = new Uint8Array(nodeCount);
		this.probedHeights = [];
	}

	/** Probes columns until the time budget runs out; returns true once every column is done. */
	build(budgetMs = Number.POSITIVE_INFINITY): boolean {
		const deadline = performance.now() + budgetMs;
		const total = this.columns * this.rows;
		while (this.nextColumn < total) {
			this.probeColumn(this.nextColumn);
			this.nextColumn++;
			this.columnStart[this.nextColumn] = this.probedHeights.length;
			if (this.nextColumn === total) this.finish(Float32Array.from(this.probedHeights));
			if ((this.nextColumn & 31) === 0 && performance.now() >= deadline) break;
		}
		return this.isComplete;
	}

	private probeColumn(column: number): void {
		const x = this.minX + (column % this.columns) * this.cellSize;
		const z = this.minZ + Math.floor(column / this.columns) * this.cellSize;
		this.ray.origin.set(x, this.maxY + 0.01, z);
		this.triangles.length = 0;
		this.collisionWorld.octree.getRayTriangles(this.ray, this.triangles);

		const surfaces = this.surfaces;
		surfaces.length = 0;
		for (const triangle of this.triangles) {
			triangle.getNormal(this.normal);
			if (Math.abs(this.normal.y) < MIN_WALKABLE_NORMAL_Y) continue;
			if (!this.ray.intersectTriangle(triangle.a, triangle.b, triangle.c, false, this.hit)) continue;
			if (this.hit.y < this.minY || this.hit.y > this.maxY) continue;
			surfaces.push(this.hit.y);
		}
		this.triangles.length = 0;
		surfaces.sort((a, b) => b - a);

		let previous = Number.POSITIVE_INFINITY;
		for (const y of surfaces) {
			if (previous - y < SURFACE_MERGE_DISTANCE) continue;
			previous = y;
			this.probe.set(x, y, z);
			if (this.collisionWorld.isBodyBlocked(this.probe)) continue;
			this.probedHeights.push(y);
		}
	}

	nodePosition(node: number, target: Point = { x: 0, y: 0, z: 0 }): Point {
		const column = this.columnOf(node);
		target.x = this.minX + (column % this.columns) * this.cellSize;
		target.y = this.heightOf(node);
		target.z = this.minZ + Math.floor(column / this.columns) * this.cellSize;
		return target;
	}

	private nearestNode(point: Point): number {
		const centerI = Math.round((point.x - this.minX) / this.cellSize);
		const centerJ = Math.round((point.z - this.minZ) / this.cellSize);
		let best = -1;
		let bestScore = Number.POSITIVE_INFINITY;
		for (let ring = 0; ring <= NEAREST_SEARCH_RINGS; ring++) {
			for (let j = centerJ - ring; j <= centerJ + ring; j++) {
				for (let i = centerI - ring; i <= centerI + ring; i++) {
					if (Math.max(Math.abs(i - centerI), Math.abs(j - centerJ)) !== ring) continue;
					if (i < 0 || j < 0 || i >= this.columns || j >= this.rows) continue;
					const column = j * this.columns + i;
					for (let node = this.startOf(column); node < this.startOf(column + 1); node++) {
						const height = this.heightOf(node);
						const dy = Math.abs(height - point.y);
						if (dy > NEAREST_MAX_HEIGHT_DIFFERENCE) continue;
						const dx = this.minX + i * this.cellSize - point.x;
						const dz = this.minZ + j * this.cellSize - point.z;
						const score = Math.hypot(dx, dz) + dy * 0.5;
						if (score < bestScore) {
							bestScore = score;
							best = node;
						}
					}
				}
			}
			if (best !== -1) return best;
		}
		return -1;
	}

	nearestPoint(point: Point): Point | null {
		const node = this.nearestNode(point);
		return node === -1 ? null : this.nodePosition(node);
	}

	/**
	 * Whether the node is on a patch of ground too small to lead anywhere,
	 * such as the top of a seat or a platform with no way down.
	 */
	isIsland(start: number): boolean {
		const seen = new Set([start]);
		const queue = [start];
		// The walk adds to the queue while it goes through it.
		for (const node of queue) {
			for (let direction = 0; direction < DIRECTIONS.length; direction++) {
				if (!this.edgeOpen(node, direction)) continue;
				const next = this.neighbour(node, direction);
				if (seen.has(next)) continue;
				seen.add(next);
				if (seen.size >= ISLAND_NODES) return false;
				queue.push(next);
			}
		}
		return true;
	}

	/** Whether no route can start from a point, because the ground under it is an island. */
	isStranded(point: Point): boolean {
		if (!this.isComplete) return false;
		const node = this.nearestNode(point);
		return node !== -1 && this.isIsland(node);
	}

	/**
	 * The nearest ground within reach of a point where a body fits and can
	 * walk on from, for someone standing up from a seat or stranded where no
	 * route starts; null when there is none.
	 */
	standingPointNear(point: Point, radius = STANDING_RADIUS): Point | null {
		if (!this.isComplete) return null;
		const centerI = Math.round((point.x - this.minX) / this.cellSize);
		const centerJ = Math.round((point.z - this.minZ) / this.cellSize);
		const rings = Math.ceil(radius / this.cellSize);
		const candidates: { node: number; score: number }[] = [];
		for (let j = centerJ - rings; j <= centerJ + rings; j++) {
			for (let i = centerI - rings; i <= centerI + rings; i++) {
				if (i < 0 || j < 0 || i >= this.columns || j >= this.rows) continue;
				const distance = Math.hypot(this.minX + i * this.cellSize - point.x, this.minZ + j * this.cellSize - point.z);
				if (distance > radius) continue;
				const column = j * this.columns + i;
				for (let node = this.startOf(column); node < this.startOf(column + 1); node++) {
					const height = this.heightOf(node);
					const rise = Math.abs(height - point.y);
					if (rise <= NEAREST_MAX_HEIGHT_DIFFERENCE) candidates.push({ node, score: distance + rise * 0.5 });
				}
			}
		}
		candidates.sort((a, b) => a.score - b.score);
		for (const { node } of candidates) {
			if (this.failedNodes.has(node)) continue;
			const position = this.nodePosition(node);
			this.probe.set(position.x, position.y, position.z);
			if (this.collisionWorld.isBodyStuck(this.probe) || this.isIsland(node)) continue;
			return position;
		}
		return null;
	}

	/** Neighbour node in a direction, choosing the level reachable by a step or small drop. */
	private neighbour(node: number, direction: number): number {
		const column = this.columnOf(node);
		const [alongX, alongZ] = DIRECTIONS[direction] ?? [0, 0];
		const i = (column % this.columns) + alongX;
		const j = Math.floor(column / this.columns) + alongZ;
		if (i < 0 || j < 0 || i >= this.columns || j >= this.rows) return -1;
		const height = this.heightOf(node);
		let best = -1;
		let bestDifference = Number.POSITIVE_INFINITY;
		const targetColumn = j * this.columns + i;
		for (let candidate = this.startOf(targetColumn); candidate < this.startOf(targetColumn + 1); candidate++) {
			const rise = this.heightOf(candidate) - height;
			if (rise > MAX_STEP_HEIGHT || -rise > MAX_DROP_HEIGHT) continue;
			if (Math.abs(rise) < bestDifference) {
				bestDifference = Math.abs(rise);
				best = candidate;
			}
		}
		return best;
	}

	private edgeOpen(node: number, direction: number): boolean {
		if (this.failedNodes.size > 0 && this.failedNodes.has(this.neighbour(node, direction))) return false;
		const slot = node * DIRECTIONS.length + direction;
		if (this.edges[slot] !== EDGE_UNKNOWN) return this.edges[slot] === EDGE_OPEN;
		const target = this.neighbour(node, direction);
		let open = target !== -1;
		const straightParts = DIAGONAL_PARTS[direction];
		if (open && straightParts) {
			const [alongX, alongZ] = straightParts;
			open = this.edgeOpen(node, alongX) && this.edgeOpen(node, alongZ);
		}
		// A step is taken straight on, and only where the stair has no drop
		// beside it, so a route cannot clip the side of a stair next to the
		// open edge it overhangs.
		if (open && Math.abs(this.heightOf(target) - this.heightOf(node)) > LEVEL_TOLERANCE) {
			open = direction < 4 && !this.dropBeside(target, direction) && !this.dropBeside(node, direction);
		}
		if (open) open = !this.sweepBlocked(this.nodePosition(node), this.nodePosition(target));
		this.edges[slot] = open ? EDGE_OPEN : EDGE_BLOCKED;
		return open;
	}

	/**
	 * Whether either side of a node, across the direction of travel, falls
	 * away below it. It reads the ground itself, since the cell beside a step
	 * is often too close to the step for a body and records no surface.
	 */
	private dropBeside(node: number, direction: number): boolean {
		const position = this.nodePosition(node, this.from);
		for (const side of direction < 2 ? [2, 3] : [0, 1]) {
			const [alongX, alongZ] = DIRECTIONS[side] ?? [0, 0];
			const x = position.x + alongX * this.cellSize;
			const z = position.z + alongZ * this.cellSize;
			const ground = getGroundHeight(x, z, this.collisionWorld.octree, position.y - DROP_SEARCH_DEPTH, position.y + MAX_STEP_HEIGHT);
			if (ground !== null && ground < position.y - LEVEL_TOLERANCE) return true;
		}
		return false;
	}

	/** Marks the move from a point toward another as impassable, after a resident failed to make it. */
	blockStep(from: Point, toward: GroundPoint): void {
		const node = this.nearestNode(from);
		if (node === -1) return;
		const angle = Math.atan2(toward.z - from.z, toward.x - from.x);
		let direction = 0;
		let best = Number.POSITIVE_INFINITY;
		DIRECTIONS.forEach(([dx, dz], index) => {
			const difference = Math.abs(angleBetween(angle, Math.atan2(dz, dx)));
			if (difference < best) {
				best = difference;
				direction = index;
			}
		});
		this.edges[node * DIRECTIONS.length + direction] = EDGE_BLOCKED;
		const target = this.neighbour(node, direction);
		if (target === -1) return;
		this.edges[target * DIRECTIONS.length + (REVERSE_DIRECTION[direction] ?? direction)] = EDGE_BLOCKED;
		this.failedNodes.add(target);
	}

	/** Body sweep between two points, taken at the higher of the two so a step's riser does not count as a wall. */
	private sweepBlocked(a: Point, b: Point, radius = CHARACTER_RADIUS): boolean {
		const y = Math.max(a.y, b.y);
		this.from.set(a.x, y, a.z);
		this.to.set(b.x, y, b.z);
		return this.collisionWorld.isBodyBlocked(this.from, this.to, radius);
	}

	/** Extra cost of standing on a node close to a wall, so routes keep to the middle of doors and corridors. */
	private penaltyAt(node: number): number {
		let penalty = this.wallPenalty[node] ?? Number.NaN;
		if (Number.isNaN(penalty)) {
			penalty = this.collisionWorld.isBodyBlocked(this.nodePosition(node, this.probe), this.probe, CHARACTER_RADIUS + WALL_MARGIN) ? WALL_PENALTY : 0;
			this.wallPenalty[node] = penalty;
		}
		return penalty;
	}

	private startSearch(start: number, score: number): void {
		for (const node of this.touched) {
			this.cost[node] = Number.POSITIVE_INFINITY;
			this.cameFrom[node] = -1;
			this.closed[node] = 0;
		}
		this.touched.length = 0;
		this.heapNodes.length = 0;
		this.heapScores.length = 0;
		this.cost[start] = 0;
		this.touched.push(start);
		this.heapPush(start, score);
	}

	/** Queues the neighbours that are cheaper to reach through `node`, by their cost so far plus `remaining(neighbour)`. */
	private openNeighbours(node: number, remaining: (node: number) => number, penalty: (node: number) => number): void {
		for (let direction = 0; direction < DIRECTIONS.length; direction++) {
			if (!this.edgeOpen(node, direction)) continue;
			const next = this.neighbour(node, direction);
			if (this.closed[next]) continue;
			const step = (direction >= 4 ? Math.SQRT2 : 1) * this.cellSize + Math.abs(this.heightOf(next) - this.heightOf(node)) + penalty(next);
			const candidate = this.costOf(node) + step;
			if (candidate >= this.costOf(next)) continue;
			if (this.costOf(next) === Number.POSITIVE_INFINITY) this.touched.push(next);
			this.cost[next] = candidate;
			this.cameFrom[next] = node;
			this.heapPush(next, candidate + remaining(next));
		}
	}

	private heapPush(node: number, score: number): void {
		const nodes = this.heapNodes;
		const scores = this.heapScores;
		let index = nodes.length;
		nodes.push(node);
		scores.push(score);
		while (index > 0) {
			const parent = (index - 1) >> 1;
			const parentScore = scores[parent] ?? Number.NaN;
			if (parentScore <= score) break;
			nodes[index] = nodes[parent] ?? -1;
			scores[index] = parentScore;
			index = parent;
		}
		nodes[index] = node;
		scores[index] = score;
	}

	/** Takes out the node with the lowest score; -1 when there is none. */
	private heapPop(): number {
		const nodes = this.heapNodes;
		const scores = this.heapScores;
		const top = nodes[0] ?? -1;
		const lastNode = nodes.pop() ?? -1;
		const lastScore = scores.pop() ?? Number.NaN;
		if (nodes.length > 0) {
			let index = 0;
			while (true) {
				const left = index * 2 + 1;
				if (left >= nodes.length) break;
				const leftScore = scores[left] ?? Number.NaN;
				const rightScore = scores[left + 1] ?? Number.POSITIVE_INFINITY;
				const child = rightScore < leftScore ? left + 1 : left;
				const childScore = Math.min(leftScore, rightScore);
				if (childScore >= lastScore) break;
				nodes[index] = nodes[child] ?? -1;
				scores[index] = childScore;
				index = child;
			}
			nodes[index] = lastNode;
			scores[index] = lastScore;
		}
		return top;
	}

	private heuristic(node: number, goal: number): number {
		const a = this.columnOf(node);
		const b = this.columnOf(goal);
		const dx = Math.abs((a % this.columns) - (b % this.columns));
		const dz = Math.abs(Math.floor(a / this.columns) - Math.floor(b / this.columns));
		return (Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz)) * this.cellSize;
	}

	private search(start: number, goal: number): boolean {
		const remaining = (node: number) => this.heuristic(node, goal);
		this.startSearch(start, remaining(start));

		while (this.heapNodes.length > 0) {
			const node = this.heapPop();
			if (this.closed[node]) continue;
			if (node === goal) return true;
			this.closed[node] = 1;

			this.openNeighbours(node, remaining, (next) => this.penaltyAt(next));
		}
		return false;
	}

	/**
	 * A* toward a point a resident may not be able to stand on, such as a seat: the
	 * goal is a virtual node reached from any ground within `radius` of the
	 * point and at most a step above it, costing the remaining horizontal
	 * distance. Returns the ground node to stop on, or -1.
	 */
	private searchNear(start: number, point: Point, radius: number, depthBelow = NEAREST_MAX_HEIGHT_DIFFERENCE): number {
		const minY = point.y - depthBelow;
		const maxY = point.y + MAX_STEP_HEIGHT;
		const position = { x: 0, y: 0, z: 0 };
		const distance = (node: number) => {
			this.nodePosition(node, position);
			return Math.hypot(position.x - point.x, position.z - point.z);
		};
		this.startSearch(start, distance(start));
		let best = -1;
		let bestScore = Number.POSITIVE_INFINITY;

		while ((this.heapScores[0] ?? Number.POSITIVE_INFINITY) < bestScore) {
			const node = this.heapPop();
			if (this.closed[node]) continue;
			this.closed[node] = 1;

			const remaining = distance(node);
			const height = this.heightOf(node);
			if (remaining <= radius && height >= minY && height <= maxY && this.costOf(node) + remaining < bestScore) {
				best = node;
				bestScore = this.costOf(node) + remaining;
			}

			this.openNeighbours(node, distance, (next) => this.penaltyAt(next));
		}
		return best;
	}

	/** Cheapest reachable node, by route cost, that satisfies `isGoal(position)`, or -1. */
	private searchWhere(start: number, isGoal: (position: Point) => boolean): number {
		const position = { x: 0, y: 0, z: 0 };
		const none = () => 0;
		this.startSearch(start, 0);

		while (this.heapNodes.length > 0) {
			const node = this.heapPop();
			if (this.closed[node]) continue;
			this.closed[node] = 1;
			if (isGoal(this.nodePosition(node, position))) return node;

			this.openNeighbours(node, none, none);
		}
		return -1;
	}

	/** Whether a straight walk between two points stays on reachable ground without hitting anything. */
	private clearLine(a: Point, b: Point): boolean {
		const length = Math.hypot(b.x - a.x, b.z - a.z);
		const samples = Math.max(1, Math.ceil(length / SIGHT_SAMPLE_SPACING));
		let previous = a;
		for (let index = 1; index <= samples; index++) {
			const t = index / samples;
			const x = a.x + (b.x - a.x) * t;
			const z = a.z + (b.z - a.z) * t;
			const column = this.columnNear(x, z);
			if (column === -1) return false;
			let height = Number.NaN;
			for (let node = this.startOf(column); node < this.startOf(column + 1); node++) {
				const candidate = this.heightOf(node);
				const rise = candidate - previous.y;
				if (rise <= MAX_STEP_HEIGHT && -rise <= MAX_DROP_HEIGHT) {
					if (this.failedNodes.has(node)) return false;
					height = candidate;
					break;
				}
			}
			if (Number.isNaN(height) || Math.abs(height - previous.y) > LEVEL_TOLERANCE) return false;
			const point = { x, y: height, z };
			if (this.sweepBlocked(previous, point, CHARACTER_RADIUS + SMOOTHING_MARGIN)) return false;
			previous = point;
		}
		return true;
	}

	private columnNear(x: number, z: number): number {
		const i = Math.round((x - this.minX) / this.cellSize);
		const j = Math.round((z - this.minZ) / this.cellSize);
		if (i < 0 || j < 0 || i >= this.columns || j >= this.rows) return -1;
		return j * this.columns + i;
	}

	/** Route between two points as waypoints, or null when there is none. */
	findPath(from: Point, to: Point): Point[] | null {
		if (!this.isComplete) return null;
		const start = this.nearestNode(from);
		const goal = this.nearestNode(to);
		if (start === -1 || goal === -1) return null;
		if (start !== goal && !this.search(start, goal)) return null;
		return this.pathBetween(start, goal);
	}

	/** Route to the reachable ground closest to a point nobody can stand on, such as the floor beside a seat, or null when there is none. */
	findPathNear(from: Point, to: Point, radius = APPROACH_RADIUS, depthBelow = NEAREST_MAX_HEIGHT_DIFFERENCE): Point[] | null {
		if (!this.isComplete) return null;
		const start = this.nearestNode(from);
		if (start === -1) return null;
		const goal = this.searchNear(start, to, radius, depthBelow);
		return goal === -1 ? null : this.pathBetween(start, goal);
	}

	/** Route to the nearest reachable point that satisfies `isGoal(position)`, or null when there is none. */
	findPathWhere(from: Point, isGoal: (position: Point) => boolean): Point[] | null {
		if (!this.isComplete) return null;
		const start = this.nearestNode(from);
		if (start === -1) return null;
		const goal = this.searchWhere(start, isGoal);
		return goal === -1 ? null : this.pathBetween(start, goal);
	}

	private pathBetween(start: number, goal: number): Point[] {
		const points: Point[] = [];
		for (let node = goal; node !== start; node = this.cameFrom[node] ?? start) points.push(this.nodePosition(node));
		points.push(this.nodePosition(start));
		return this.smooth(points.reverse());
	}

	/** Leaves out the points between two others that a straight walk joins. */
	private smooth(points: Point[]): Point[] {
		const [first, ...rest] = points;
		if (!first || points.length <= 2) return points;
		const smoothed = [first];
		let anchor = first;
		let steps = 0;
		for (const [index, point] of rest.entries()) {
			const next = rest[index + 1];
			steps++;
			if (next && steps < SMOOTHING_LOOKAHEAD && this.clearLine(anchor, next)) continue;
			smoothed.push(point);
			anchor = point;
			steps = 0;
		}
		return smoothed;
	}
}

/** Raised whenever probing changes, so grids kept from an earlier version are probed again. */
export const NAVIGATION_VERSION = 3;

export function createNavigationGrid(collisionWorld: WorldCollision, options: GridOptions): NavigationGrid {
	return new NavigationGrid(collisionWorld, options);
}

export function buildNavigationGrid(collisionWorld: WorldCollision, options: GridOptions): NavigationGrid {
	const grid = new NavigationGrid(collisionWorld, options);
	grid.build();
	return grid;
}
