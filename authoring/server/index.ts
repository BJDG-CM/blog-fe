import { HOST, PORT, createApp } from './app';

createApp().listen(PORT, HOST, () => {
  console.log(`Authoring server listening on http://${HOST}:${PORT}`);
});
