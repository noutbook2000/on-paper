// Reads the picture of a plan beside the page, so that the page stays awake meanwhile.
import { read } from './read.js';

onmessage = ({ data }) => {
  const found = read(data, (share) => postMessage({ share }));
  postMessage({ found }, [found.chalk.px.buffer, found.free.buffer, found.tight.buffer]);
};
