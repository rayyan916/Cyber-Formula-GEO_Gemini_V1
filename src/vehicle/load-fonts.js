import markURL from './fonts/mark.woff2';
import interURL from './fonts/inter.ttf';
import displayURL from './fonts/display.woff2';

export async function loadFonts() {
  await Promise.all(
    [
      ['BodyMark', markURL],
      ['Detail', interURL],
      ['Race', displayURL],
    ].map(async ([family, url]) => {
      try {
        const face = await new FontFace(family, 'url(' + url + ')', { weight: '100 1000' }).load();
        document.fonts.add(face);
      } catch (e) {
        console.warn(e);
      }
    }),
  );
}
