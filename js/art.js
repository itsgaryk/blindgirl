// The enlarged art of the games: the browser decodes it, away from the game's own thread. webCreateArt in
// native/webgl.c takes the pictures.

/** How many times the size of the original the files are */
const SCALE = 3;

const decoded = new Map();
globalThis.decodedArt = decoded;

export function decode(number, file, scale) {
	// as they are: the games have their own ways with alpha
	const options = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
	const blob = new Blob([file], { type: 'image/webp' });
	createImageBitmap(blob, options).then(async picture => {
		// twice the size does for most phones and saves more than half of the memory
		// (no resizeQuality: with 'high', Firefox makes transparent pictures opaque)
		if (scale <= 2 && picture.width > 2048) {
			const small = await createImageBitmap(blob, {
				...options,
				resizeWidth: Math.round(picture.width * 2 / SCALE),
				resizeHeight: Math.round(picture.height * 2 / SCALE)
			});
			picture.close();
			picture = small;
		}
		decoded.set(number, picture);
	}).catch(error => {
		// the game goes on with the original
		console.warn('art:', error);
	});
}

export function isDecoded(number) {
	return decoded.has(number);
}
