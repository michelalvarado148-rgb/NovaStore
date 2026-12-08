process.env.DATABASE_PATH = '/tmp/fftest/novastore.db';
import { saveImage } from '../src/lib/media';
import { setSetting, getSetting } from '../src/lib/catalog';

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

(async () => {
  const url = await saveImage(png, 'image/png', 'banner');
  setSetting('hero_banner_image', url);
  console.log('BANNER_URL=' + url);
  console.log('SETTING=' + getSetting('hero_banner_image'));
})();
