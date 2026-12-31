import { later } from '../../ui/later';

/** The photo reader, fetched the first time a photo is read. */
export const RecognitionDialog = later(() => import('./RecognitionDialog').then((m) => m.RecognitionDialog), () => null);
