import { Box3, Matrix4, Ray, Triangle, Vector3 } from 'three';
import type { BufferGeometry, InstancedMesh, Mesh, Object3D } from 'three';
import { Octree } from 'three/addons/math/Octree.js';
import type { Point } from '../../../types/world.ts';
import { isMesh } from '../environment/drawDistance.ts';
import { getGroundHeight } from './groundHeight.ts';
import { clampToBounds } from './clampToBounds.ts';
import type { NavigationGrid } from './worldNavigation.ts';

export const CHARACTER_HEIGHT = 1.8;
export const PLAYER_EYE_HEIGHT = 1.6;
export const MAX_MOVEMENT_DELTA = 0.1;
export const CHARACTER_RADIUS = 0.25;
export const MAX_STEP_HEIGHT = 0.25;
export const MAX_DROP_HEIGHT = 0.35;
export const SWIM_DEPTH = 1.1;
export const LEAVE_WATER_DEPTH = 0.9;
export const MAX_FALL_HEIGHT = 2;
const AIR_GROUND_SEARCH = 3.5;
const MOVEMENT_STEP = 0.08;
const CONTACT_MARGIN = 0.005;
const SPAWN_SPACING = 0.6;
const MAX_SPAWN_RINGS = 40;
const INSIDE_PROBES = [new Vector3(1, 0, 0), new Vector3(-1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, 0, -1)];
const COLLISION_NAME = /collision/i;
const WATER_SEARCH_HEIGHT = 4;
const SEAL_DIRECTIONS = 16;
const SEAL_REACH = 3;
const SEAL_DEPTH = 0.3;
const SEAL_HEIGHT = CHARACTER_HEIGHT + 0.4;
const SEAL_PROBE = 0.15;

/** The faces of a box, as the indices of their corners: the bottom's four and then the top's. */
const BOX_FACES: [number, number, number, number][] = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];

/** What the environment file writes on a node, as far as collision goes. */
interface NodeMarks {
	lowDetail?: boolean;
	passable?: boolean;
	vera?: { type: string; id: string };
}

interface MoveOptions {
	canFall?: boolean;
	withBlockers?: boolean;
}

/** The walls on either side of an opening, and the direction that goes from one to the other. */
interface Opening {
	across: Vector3;
	ahead: number;
	behind: number;
}

const isInstancedMesh = (mesh: Mesh): mesh is InstancedMesh => 'isInstancedMesh' in mesh;
const isCoordinate = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

export class WorldCollision {
	readonly octree = new Octree();
	readonly bounds = new Box3();
	triangleCount = 0;
	/** The blocking object the last movement touched. */
	blockedBy: string | null = null;
	disposed = false;
	private readonly waterOctree = new Octree();
	private hasWater = false;
	private readonly blockers = new Map<string, Octree>();
	private passableObjectIds = new Set<string>();
	private readonly bodyBounds = new Box3();
	private readonly candidates: Triangle[] = [];
	private readonly destination = new Vector3();

	/** `blockingObjectIds` are the objects whose meshes block the player only, until they turn passable. */
	constructor(scene: Object3D, { blockingObjectIds = [] }: { blockingObjectIds?: Iterable<string> } = {}) {
		// Residents keep to zone access, so blocking objects stop only the player.
		const blocking = new Set(blockingObjectIds);
		const blockerOrigins = new Map<string, Vector3>();
		scene.updateWorldMatrix(true, true);

		const instanceMatrix = new Matrix4();
		const worldMatrix = new Matrix4();
		const collect = (node: Object3D, parentVisible: boolean, parentCollider: boolean, parentPassable: boolean, parentBlocker: Octree | null) => {
			const marks: NodeMarks = node.userData;
			// A low-detail version stands in for geometry that already collides.
			if (marks.lowDetail === true) return;
			const collider = parentCollider || COLLISION_NAME.test(node.name);
			const visible = parentVisible && node.visible;
			const passable = parentPassable || marks.passable === true;
			const blockerId = marks.vera?.type === 'object' && blocking.has(marks.vera.id) ? marks.vera.id : null;
			if (blockerId !== null) blockerOrigins.set(blockerId, node.getWorldPosition(new Vector3()));
			const blocker = blockerId !== null ? this.blockerFor(blockerId) : parentBlocker;
			if (isMesh(node) && passable && visible) {
				this.addGeometry(node.geometry, node.matrixWorld, this.waterOctree);
				this.hasWater = true;
			} else if (isMesh(node) && !passable && (visible || collider)) {
				if (isInstancedMesh(node)) {
					for (let instance = 0; instance < node.count; instance++) {
						node.getMatrixAt(instance, instanceMatrix);
						worldMatrix.multiplyMatrices(node.matrixWorld, instanceMatrix);
						this.addGeometry(node.geometry, worldMatrix, blocker ?? this.octree);
					}
				} else {
					this.addGeometry(node.geometry, node.matrixWorld, blocker ?? this.octree);
				}
			}
			for (const child of node.children) collect(child, visible, collider, passable, blocker);
			if (collider) node.visible = false;
		};
		collect(scene, true, false, false, null);
		if (this.triangleCount === 0) throw new Error('This environment has no geometry for collision.');
		this.octree.build();
		if (this.hasWater) this.waterOctree.build();
		for (const [objectId, octree] of this.blockers) {
			if (octree.triangles.length === 0) this.sealOpening(octree, blockerOrigins.get(objectId));
			if (octree.triangles.length === 0) this.blockers.delete(objectId);
			else octree.build();
		}
	}

	/**
	 * A blocking object with no meshes of its own seals the opening its marker
	 * stands in: the narrowest span between walls on either side of it, at
	 * chest height, gets a thin wall of its own, floor to above head height.
	 */
	private sealOpening(octree: Octree, origin: Vector3 | undefined): void {
		if (!origin) return;
		const chest = new Vector3(origin.x, origin.y + CHARACTER_HEIGHT / 2, origin.z);
		let narrowest: Opening | null = null;
		for (let step = 0; step < SEAL_DIRECTIONS; step++) {
			const angle = (Math.PI * step) / SEAL_DIRECTIONS;
			const across = new Vector3(Math.cos(angle), 0, Math.sin(angle));
			const ahead = this.distanceToWall(chest, across);
			const behind = this.distanceToWall(chest, across.clone().negate());
			if (ahead === null || behind === null) continue;
			if (!narrowest || ahead + behind < narrowest.ahead + narrowest.behind) narrowest = { across, ahead, behind };
		}
		if (!narrowest) return;

		const { across, ahead, behind } = narrowest;
		const through = new Vector3(-across.z, 0, across.x).multiplyScalar(SEAL_DEPTH / 2);
		const corner = (side: number, depth: number, height: number) => new Vector3(origin.x, origin.y + height, origin.z)
			.addScaledVector(across, side)
			.addScaledVector(through, depth);
		const bottom = [corner(-behind, -1, 0), corner(ahead, -1, 0), corner(ahead, 1, 0), corner(-behind, 1, 0)];
		const top = bottom.map((point) => point.clone().setY(origin.y + SEAL_HEIGHT));
		const points = [...bottom, ...top];
		for (const face of BOX_FACES) {
			const [a, b, c, d] = face.map((index) => points[index]);
			octree.addTriangle(new Triangle(a, b, c));
			octree.addTriangle(new Triangle(a, c, d));
		}
	}

	private blockerFor(objectId: string): Octree {
		const octree = this.blockers.get(objectId) ?? new Octree();
		this.blockers.set(objectId, octree);
		return octree;
	}

	/**
	 * How far along a direction the first geometry is, probed with a small box
	 * so walls running alongside the line and thin fences are found as well.
	 * Null when there is none within reach.
	 */
	private distanceToWall(origin: Vector3, direction: Vector3): number | null {
		const size = new Vector3(SEAL_PROBE * 2, SEAL_PROBE * 2, SEAL_PROBE * 2);
		const box = new Box3();
		const point = new Vector3();
		const found: Triangle[] = [];
		for (let distance = SEAL_PROBE; distance <= SEAL_REACH; distance += SEAL_PROBE) {
			box.setFromCenterAndSize(point.copy(origin).addScaledVector(direction, distance), size);
			found.length = 0;
			this.octree.getBoxTriangles(box, found);
			if (found.some((triangle) => box.intersectsTriangle(triangle))) return distance;
		}
		return null;
	}

	/** The solid objects that no longer block the player. */
	setPassableObjects(objectIds: Iterable<string>): void {
		this.passableObjectIds = new Set(objectIds);
	}

	private addGeometry(geometry: BufferGeometry, matrix: Matrix4, octree = this.octree): void {
		const positions = geometry.getAttribute('position');
		if (!positions) return;
		const indices = geometry.index;
		const start = geometry.drawRange.start;
		const end = Math.min(indices?.count ?? positions.count, start + geometry.drawRange.count);
		for (let offset = start; offset + 2 < end; offset += 3) {
			const vertex = (corner: number) => new Vector3()
				.fromBufferAttribute(positions, indices ? indices.getX(offset + corner) : offset + corner)
				.applyMatrix4(matrix);
			const triangle = new Triangle(vertex(0), vertex(1), vertex(2));
			if (triangle.getArea() === 0) continue;
			octree.addTriangle(triangle);
			if (octree !== this.octree) continue;
			for (const corner of [triangle.a, triangle.b, triangle.c]) this.bounds.expandByPoint(corner);
			this.triangleCount++;
		}
	}

	/**
	 * Whether a body moving between two points touches geometry. With
	 * `withBlockers`, the blocking objects that are not passable count too, and
	 * the one touched is left in `blockedBy`.
	 */
	isBodyBlocked(from: Point, to = from, radius = CHARACTER_RADIUS, withBlockers = false): boolean {
		this.bodyBounds.min.set(
			Math.min(from.x, to.x) - radius,
			Math.min(from.y, to.y) + MAX_STEP_HEIGHT + CONTACT_MARGIN,
			Math.min(from.z, to.z) - radius,
		);
		this.bodyBounds.max.set(
			Math.max(from.x, to.x) + radius,
			Math.max(from.y, to.y) + CHARACTER_HEIGHT,
			Math.max(from.z, to.z) + radius,
		);
		if (this.touches(this.octree)) return true;
		if (!withBlockers) return false;
		for (const [objectId, octree] of this.blockers) {
			if (this.passableObjectIds.has(objectId) || !this.touches(octree)) continue;
			this.blockedBy = objectId;
			return true;
		}
		return false;
	}

	private touches(octree: Octree): boolean {
		this.candidates.length = 0;
		octree.getBoxTriangles(this.bodyBounds, this.candidates);
		return this.candidates.some((triangle) => this.bodyBounds.intersectsTriangle(triangle));
	}

	private tryStep(position: Vector3, dx: number, dz: number, canFall = false, withBlockers = false): boolean | 'fall' {
		const clamped = clampToBounds(position.x + dx, position.y, position.z + dz, this.bounds);
		this.destination.set(clamped.x, position.y, clamped.z);
		// Check at the current foot height before probing a higher surface.
		if (this.isBodyBlocked(position, this.destination, CHARACTER_RADIUS, withBlockers)) return false;
		const groundY = getGroundHeight(
			clamped.x, clamped.z, this.octree,
			position.y - MAX_DROP_HEIGHT, position.y + MAX_STEP_HEIGHT,
		);
		if (groundY === null) {
			if (!canFall) return false;
			const landingY = getGroundHeight(clamped.x, clamped.z, this.octree, position.y - MAX_FALL_HEIGHT, position.y - MAX_DROP_HEIGHT);
			if (landingY === null) return false;
			position.copy(this.destination);
			return 'fall';
		}
		this.destination.y = groundY;
		if (this.isBodyBlocked(position, this.destination, CHARACTER_RADIUS, withBlockers)) return false;
		position.copy(this.destination);
		return true;
	}

	/**
	 * Walks along the ground. With `canFall`, stepping off a ledge up to
	 * MAX_FALL_HEIGHT high is allowed and reported as 'falling'; otherwise
	 * ledges block like walls. With `withBlockers`, blocking objects block too,
	 * and the last one walked into is left in `blockedBy`.
	 */
	move(position: Vector3, dx: number, dz: number, { canFall = false, withBlockers = false }: MoveOptions = {}): 'grounded' | 'falling' {
		this.blockedBy = null;
		const steps = Math.ceil(Math.hypot(dx, dz) / MOVEMENT_STEP);
		if (steps === 0) return 'grounded';
		const stepX = dx / steps;
		const stepZ = dz / steps;
		for (let step = 0; step < steps; step++) {
			const moved = this.tryStep(position, stepX, stepZ, canFall, withBlockers);
			if (moved === 'fall') return 'falling';
			if (moved) continue;
			if (stepX === 0 || stepZ === 0) break;
			const movedX = this.tryStep(position, stepX, 0, canFall, withBlockers);
			if (movedX === 'fall') return 'falling';
			const movedZ = this.tryStep(position, 0, stepZ, canFall, withBlockers);
			if (movedZ === 'fall') return 'falling';
			if (!movedX && !movedZ) break;
		}
		return 'grounded';
	}

	/**
	 * Moves a body through the air for one frame. `velocity.y` is changed in
	 * place: zeroed when the head bumps something. Horizontal movement stops
	 * at walls and wherever there is no ground within reach below, so a jump
	 * can never carry the body off the edge of the world. Returns whether it
	 * landed. With `withBlockers`, blocking objects stop horizontal movement too.
	 */
	airStep(position: Vector3, velocity: Point, seconds: number, withBlockers = false): { landed: boolean } {
		const dx = velocity.x * seconds;
		const dz = velocity.z * seconds;
		const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / MOVEMENT_STEP));
		for (let step = 0; step < steps; step++) {
			const clamped = clampToBounds(position.x + dx / steps, position.y, position.z + dz / steps, this.bounds);
			this.destination.set(clamped.x, position.y, clamped.z);
			if (this.isBodyBlocked(position, this.destination, CHARACTER_RADIUS, withBlockers)) break;
			const groundBelow = getGroundHeight(clamped.x, clamped.z, this.octree, position.y - AIR_GROUND_SEARCH, position.y + MAX_STEP_HEIGHT);
			if (groundBelow === null) break;
			position.x = clamped.x;
			position.z = clamped.z;
		}

		const nextY = position.y + velocity.y * seconds;
		if (velocity.y > 0) {
			this.destination.set(position.x, nextY, position.z);
			if (this.isBodyBlocked(position, this.destination)) {
				velocity.y = 0;
				return { landed: false };
			}
			position.y = nextY;
			return { landed: false };
		}

		const groundY = getGroundHeight(position.x, position.z, this.octree, nextY, position.y + MAX_STEP_HEIGHT);
		if (groundY !== null) {
			position.y = groundY;
			return { landed: true };
		}
		position.y = nextY;
		return { landed: false };
	}

	findSpawn(preferred: Point): Vector3 | null {
		const origin = clampToBounds(preferred.x, preferred.y, preferred.z, this.bounds);
		const maxHeadroomY = Math.max(origin.y + MAX_STEP_HEIGHT, this.bounds.max.y - CHARACTER_HEIGHT);
		const heights = [Math.min(origin.y + MAX_STEP_HEIGHT, maxHeadroomY), maxHeadroomY];
		const position = new Vector3();
		for (const maxY of heights) {
			for (let ring = 0; ring <= MAX_SPAWN_RINGS; ring++) {
				for (let x = -ring; x <= ring; x++) {
					for (let z = -ring; z <= ring; z++) {
						if (Math.max(Math.abs(x), Math.abs(z)) !== ring) continue;
						position.set(origin.x + x * SPAWN_SPACING, origin.y, origin.z + z * SPAWN_SPACING);
						if (!this.bounds.containsPoint(position)) continue;
						const groundY = getGroundHeight(position.x, position.z, this.octree, this.bounds.min.y, maxY);
						if (groundY === null) continue;
						position.y = groundY;
						if (!this.isBodyStuck(position)) return position;
					}
				}
			}
		}
		return null;
	}

	/** The first ground at or below a point, or the point itself when there is none within reach. */
	groundBelow(point: Point): Point {
		const groundY = getGroundHeight(point.x, point.z, this.octree, point.y - AIR_GROUND_SEARCH, point.y);
		return groundY === null ? point : { x: point.x, y: groundY, z: point.z };
	}

	/**
	 * Where a body stuck inside geometry can stand instead: the nearest
	 * walkable navigation point, or the nearest open ground inside the bounds.
	 * Given where the body last stood clear, the navigation point must be
	 * walkable from there, and that last spot is the fallback: the nearest
	 * point to a body pressed into a wall can lie in a room sealed behind it.
	 * Null when the body is already clear or there is nowhere to go.
	 */
	freeBodyPosition(position: Point, navigation: NavigationGrid | null = null, lastClear: Vector3 | null = null): Point | null {
		if (!this.isBodyStuck(position)) return null;
		const walkable = navigation?.nearestPoint(position);
		const reachable = (point: Point) => lastClear === null || Boolean(navigation?.findPath(point, lastClear));
		if (walkable && this.bounds.containsPoint(new Vector3(walkable.x, walkable.y, walkable.z)) && !this.isBodyStuck(walkable) && reachable(walkable)) return walkable;
		if (lastClear !== null && !this.isBodyStuck(lastClear)) return lastClear.clone();
		return this.findSpawn(position);
	}

	/**
	 * Whether a body overlaps geometry or stands wholly inside a solid, where
	 * it touches no face: rays out from its middle meet only the inside of
	 * surfaces, at least two of them.
	 */
	isBodyStuck(position: Point): boolean {
		if (this.isBodyBlocked(position)) return true;
		const middle = new Vector3(position.x, position.y + CHARACTER_HEIGHT / 2, position.z);
		const facings = INSIDE_PROBES.flatMap((direction) => {
			const triangle = this.nearestTriangleAlong(new Ray(middle, direction));
			return triangle ? [triangle.getNormal(new Vector3()).dot(direction)] : [];
		});
		return facings.length >= 2 && facings.every((facing) => facing > 0);
	}

	/** The first triangle a ray meets, facing either way. */
	private nearestTriangleAlong(ray: Ray): Triangle | null {
		const triangles: Triangle[] = [];
		this.octree.getRayTriangles(ray, triangles);
		const point = new Vector3();
		let nearest: Triangle | null = null;
		let nearestDistance = Infinity;
		for (const triangle of triangles) {
			if (!ray.intersectTriangle(triangle.a, triangle.b, triangle.c, false, point)) continue;
			const distance = point.distanceTo(ray.origin);
			if (distance < nearestDistance) {
				nearest = triangle;
				nearestDistance = distance;
			}
		}
		return nearest;
	}

	hasLineOfSight(from: Point, to: Point): boolean {
		const origin = new Vector3(from.x, from.y, from.z);
		const direction = new Vector3(to.x - from.x, to.y - from.y, to.z - from.z);
		const distance = direction.length();
		if (distance === 0) return true;
		const hit = this.octree.rayIntersect(new Ray(origin, direction.normalize()));
		return !hit || hit.distance >= distance;
	}

	/** Height of the water surface over a point standing at `groundY`, or null when it is dry. */
	waterSurfaceAbove(x: number, z: number, groundY: number): number | null {
		if (!this.hasWater) return null;
		return getGroundHeight(x, z, this.waterOctree, groundY, groundY + WATER_SEARCH_HEIGHT);
	}

	restorePlayerPosition(savedPosition: Partial<Point> | null | undefined, fallback: Vector3): Vector3 {
		const { x, y, z } = savedPosition ?? {};
		if (!isCoordinate(x) || !isCoordinate(y) || !isCoordinate(z)) return fallback.clone();
		return this.findSpawn({ x, y, z }) ?? fallback.clone();
	}

	dispose(): void {
		this.disposed = true;
		this.octree.clear();
		this.waterOctree.clear();
		for (const octree of this.blockers.values()) octree.clear();
		this.blockers.clear();
		this.candidates.length = 0;
	}
}
