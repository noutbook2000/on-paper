// Works on the picture of a plan beside the page, so that the page stays awake meanwhile.
import { drawing, read } from './read.js';

onmessage = ({ data: { find, picture } }) => {
  if (find) return postMessage({ got: drawing(picture, find) });
  const got = read(picture, (share) => postMessage({ share }));
  postMessage({ got }, [got.chalk.px.buffer, got.free.buffer, got.tight.buffer]);
};
