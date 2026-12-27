export default function manifest() {
  return {
    name: 'Krikbuzz Live', short_name: 'Krikbuzz', start_url: '/', display: 'standalone',
    background_color: '#f4f7f5', theme_color: '#0f3d2e',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
