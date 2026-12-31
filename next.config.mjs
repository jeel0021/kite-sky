export default {
  reactStrictMode: false, devIndicators: false,
  redirects: async () => [{ source: '/sitemap', destination: '/sitemap.xml', permanent: true }],
};
