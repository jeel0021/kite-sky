export default {
  reactStrictMode: false, devIndicators: false,
  // A phone that has a picture, sound or model does not ask for it again for a day. New art under an old name takes that long to reach everybody.
  headers: async () => [{ source: '/:kind(art|audio|models)/:file*', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }] }],
  redirects: async () => [{ source: '/sitemap', destination: '/sitemap.xml', permanent: true }],
};
