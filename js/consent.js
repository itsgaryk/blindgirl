// Asks before the games are downloaded, as some players pay for their mobile data.
import { frame } from './boxes.js';

const element = document.getElementById('download');
const heading = element.querySelector('h2');
const [about, advice] = element.querySelectorAll('p');
const yes = element.querySelector('button');
frame(yes);

/** At least 0.1, as nothing at all would be wrong */
export const megabytes = bytes => (Math.max(1, Math.ceil(bytes / 1e5)) / 10).toFixed(1);

/** Settles when the player wants the download, with whether that was said with a key. */
export function ask({ size, isUpdate, isAddition }) {
	heading.textContent = isUpdate ? 'update the games?' : 'download the games?';
	const amount = isUpdate || isAddition
		? `Additional data to be downloaded: ${megabytes(size)} MB.`
		: `BlindGiRl and BlindGiRl2 are ${megabytes(size)} MB together.`;
	about.textContent = `${amount} They stay on this device, so you only download them once.`;
	advice.textContent = navigator.connection?.type === 'cellular'
		? 'You are using mobile data.'
		: 'On mobile data? You may want to wait for Wi-Fi.';
	element.hidden = false;
	return new Promise(resolve => {
		yes.onclick = e => {
			element.hidden = true;
			resolve(e.detail === 0);
		};
	});
}

addEventListener('keydown', e => {
	if (!element.hidden && e.code.startsWith('Arrow')) yes.focus();
});
