import { ImageBitmapLoader, Loader, Texture, TextureLoader } from 'three';

/**
 * Loads a picture already unpacked. An <img> is unpacked when it is first drawn, on the main thread, and a new
 * place draws dozens at once, which froze the view for about 0.3 seconds.
 */
export class PictureLoader extends Loader<Texture> {
  override load(url: string, onLoad: (texture: Texture) => void, onProgress?: (event: ProgressEvent) => void, onError?: (error: unknown) => void) {
    // Only Chromium has this, and only Chromium has been checked for turning a bitmap the right way up.
    if (!('userAgentData' in navigator)) return new TextureLoader(this.manager).load(url, onLoad, onProgress, onError);
    const texture = new Texture();
    // A bitmap cannot be turned over on upload as an image can, so it is turned while it is unpacked.
    texture.flipY = false;
    new ImageBitmapLoader(this.manager)
      .setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
      .load(url, (image) => {
        texture.image = image;
        texture.needsUpdate = true;
        onLoad(texture);
      }, onProgress, onError);
    return texture;
  }
}
