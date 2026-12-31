/** A type with every field optional, at every level. Functions, maps and sets stay whole. */
type PartialDeep<Value> = Value extends ((...args: never[]) => unknown) | ReadonlyMap<unknown, unknown> | ReadonlySet<unknown>
	? Value
	: Value extends object ? { [Key in keyof Value]?: PartialDeep<Value[Key]> } : Value;

/** Test data with only the fields the test needs. The ones it has are checked against the type. */
export function fromPartial<Value>(fields: PartialDeep<NoInfer<Value>>): Value {
	return fields as Value;
}
