import { makeMask } from './bay-art';
import type { Draft, Workshop } from './bay-draft';
import { crystallize } from './salt-crystals';

type Painting = { draft: Draft; map: Workshop['map'] };

self.onmessage = (event: MessageEvent<ImageData | Painting>) => {
  const input = event.data;
  const mask = input instanceof ImageData ? input : makeMask(input.draft, input.map);
  const result = crystallize(mask);
  self.postMessage(result, { transfer: [result.data.buffer] });
};
