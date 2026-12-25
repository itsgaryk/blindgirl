// The files of the games, kept on the device so that they are downloaded only once. The browser's ordinary cache
// can't tell whether it has a file, and the player is asked before a download, with its size.

const NAME = 'blindgirl';
const base = new URL('../', import.meta.url);

/** The outer page stays when this one loads again for the other game, so it holds what must last for the visit. */
const visit = window.parent;

/** What there is: tools/web-files.py writes lists of [path, size, hash]. Another game needs no new look at the server. */
let list = visit.fileList;

/** Files of this visit, for browsers that keep nothing, such as in some private windows */
const unkept = visit.unkeptFiles ??= new Map();

const address = ([path, , hash]) => new URL(`${path}?v=${hash}`, base).href;

async function openCache() {
	try {
		return await caches.open(NAME);
	} catch {
		return null;
	}
}

const everything = () => [...list.code, ...Object.values(list.games).flat()];

/**
 * What is still to be downloaded for both games: the files, their size in bytes, whether they replace older ones,
 * and whether they add to some that are here.
 */
export async function check() {
	if (!list) {
		const response = await fetch(new URL('files.json', base), { cache: 'no-cache' });
		if (!response.ok) throw new Error(`files.json: ${response.status}`);
		list = visit.fileList = await response.json();
	}
	const kept = new Set((await (await openCache())?.keys() ?? []).map(request => request.url));
	const missing = everything().filter(file => !kept.has(address(file)) && !unkept.has(address(file)));
	const older = new Set([...kept].map(url => url.split('?')[0]));
	let size = missing.reduce((sum, file) => sum + file[1], 0);
	// the browser keeps the scripts, and loads them with the rest of the code
	if (missing.some(file => list.code.includes(file))) size += list.scripts.reduce((sum, file) => sum + file[1], 0);
	return {
		files: missing,
		size,
		isUpdate: missing.some(([path]) => older.has(new URL(path, base).href)),
		isAddition: missing.length < everything().length
	};
}

/** Downloads files and keeps each one that is complete, so a download that stopped goes on from there. */
export async function download(files, onProgress, signal) {
	const cache = await openCache();
	let loaded = 0;
	const get = async file => {
		const [path, size] = file;
		// it is kept below, and once is enough
		const response = await fetch(address(file), { cache: 'no-store', signal });
		if (!response.ok) throw new Error(`${path}: ${response.status}`);
		const chunks = [];
		let length = 0;
		for (const reader = response.body.getReader();;) {
			const { done, value } = await reader.read();
			if (done) break;
			chunks.push(value);
			// some servers have the browser unpack a .gz file, which then is longer
			const counted = Math.min(size, length);
			length += value.length;
			loaded += Math.min(size, length) - counted;
			onProgress(loaded);
		}
		if (length < size) throw new Error(`${path}: ${length} of ${size} bytes`);
		const data = new Blob(chunks);
		try {
			await cache.put(address(file), new Response(data));
		} catch {
			unkept.set(address(file), await data.arrayBuffer()); // not allowed, or no room. A blob would end with this page.
		}
	};
	// the packs are large, so one after the other: whoever stops has the first ones complete
	const packs = Object.values(list.games).flat();
	await Promise.all(files.filter(file => !packs.includes(file)).map(get));
	for (const file of files) if (packs.includes(file)) await get(file);
	await removeOld(cache);
}

async function removeOld(cache) {
	const current = new Set(everything().map(address));
	for (const { url } of await cache?.keys() ?? []) if (!current.has(url)) await cache.delete(url);
}

async function read(file) {
	const url = address(file);
	const data = unkept.has(url) ? new Blob([unkept.get(url)]) : await (await (await openCache())?.match(url))?.blob();
	if (!data) throw new Error(`${file[0]} is not on this device`);
	return data;
}

export async function readPack(id) {
	return new Uint8Array(await (await read(list.games[id][0])).arrayBuffer());
}

/** For .NET, which asks for each of its files: the kept code, unpacked. A script is loaded from its address. */
export function findCode(name) {
	const script = list.scripts.find(([path]) => path === `_framework/${name}`);
	if (script) return address(script);
	const file = list.code.find(([path]) => path === `_framework/${name}.gz`);
	return file && unpack(file);
}

async function unpack(file) {
	const data = await read(file);
	const [first, second] = new Uint8Array(await data.slice(0, 2).arrayBuffer());
	const isPacked = first === 0x1f && second === 0x8b;
	return new Response(isPacked ? data.stream().pipeThrough(new DecompressionStream('gzip')) : data, { headers: { 'Content-Type': 'application/wasm' } });
}
