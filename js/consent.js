// Asks before a game is downloaded, as some players pay for their mobile data.
import { frame } from './boxes.js';

const element = document.getElementById('download');
const heading = element.querySelector('h2');
const [about, advice] = element.querySelectorAll('p');
const [yes, no] = element.querySelectorAll('button');
const choose = document.getElementById('choose');
for (const button of [yes, no]) frame(button);

let answer = null;

/** At least 0.1, as nothing at all would be wrong */
export const megabytes = bytes => (Math.max(1, Math.ceil(bytes / 1e5)) / 10).toFixed(1);

/** Settles with whether the player wants the download. "isByKey" is for those who go on with the keyboard. */
export function ask(name, { size, isUpdate, isAddition }, isByKey) {
	heading.textContent = isUpdate ? `update ${name}?` : `download ${name}?`;
	const amount = isUpdate || isAddition ? `Additional data to be downloaded: ${megabytes(size)} MB.` : `The whole game is ${megabytes(size)} MB.`;
	about.textContent = `${isUpdate ? 'The game has been updated. ' : ''}${amount} It stays on this device, so you only download it once.`;
	advice.textContent = navigator.connection?.type === 'cellular'
		? 'You are using mobile data.'
		: 'On mobile data? You may want to wait for Wi-Fi.';
	element.hidden = false;
	choose.inert = true;
	if (isByKey) yes.focus();
	return new Promise(resolve => { answer = resolve; });
}

function close(isWanted) {
	element.hidden = true;
	choose.inert = false;
	answer(isWanted);
}

yes.addEventListener('click', () => close(true));
no.addEventListener('click', () => close(false));
addEventListener('keydown', e => {
	if (element.hidden) return;
	if (e.code === 'Escape') close(false);
	else if (e.code.startsWith('Arrow')) (document.activeElement === yes ? no : yes).focus();
	else return;
	e.preventDefault();
});
