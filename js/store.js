// === FACT STORE (DataScript) ===
// The single source of truth for game *history* (design §6, §7.1). Structured
// events, relationships, and impressions are written here as the sifting engine's
// substrate; vessel.log becomes a render cache. Uncapped, unlike the text log.
//
// M0: thin wrapper that stands the store up and proves round-trip. Schema and the
// entity upserts (Event/Relationship/Impression) arrive with M1/M2.

import ds from 'datascript';

// Schema: only attributes that need non-default cardinality/ref semantics must be
// declared. Plain scalar attributes work without a schema entry, so we keep this
// minimal and grow it as entity types land.
const SCHEMA = {
  // Relationship/impression links point at entities by ref (filled in M2).
  // 'kind' on every entity discriminates event/relationship/impression/clock.
};

let conn = null;

// Initialise (or reset) the store. Called once at world creation.
export function initStore() {
  conn = ds.create_conn(SCHEMA);
  return conn;
}

export function getConn() {
  if (!conn) initStore();
  return conn;
}

// Current database value (immutable snapshot) for querying.
export function db() {
  return ds.db(getConn());
}

// Transact a list of entity maps / datoms.
export function transact(txData) {
  return ds.transact(getConn(), txData);
}

// Run a Datalog query against the current db. Extra args bind to `:in` params after $.
//   query('[:find ?c :in $ ?from :where [?e "from" ?from] [?e "charge" ?c]]', vesselId)
export function query(q, ...params) {
  return ds.q(q, db(), ...params);
}

// Expose the raw datascript handle for advanced callers (sift.js).
export { ds };
