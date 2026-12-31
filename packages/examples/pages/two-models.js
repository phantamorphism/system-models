import { mount } from 'system-models';
import photos, { documents } from 'system-models-examples/photos';
import greenhouse from 'system-models-examples/greenhouse';

mount(document.getElementById('photos'), { text: photos.text, before: photos.before, documents });
mount(document.getElementById('greenhouse'), { text: greenhouse.text, theme: 'dark', panel: false });
