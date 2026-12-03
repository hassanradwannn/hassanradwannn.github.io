import { getCollection } from 'astro:content';
import type { APIRoute } from 'astro';

export const GET: APIRoute = async () => {
  const projects = await getCollection('work', ({ data }) => data.published);
  const paths = ['/', '/work/', ...projects.map(project => `/work/${project.id}/`)];
  const urls = paths.map(path => `<url><loc>https://hassanradwan.me${path}</loc></url>`).join('');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`, { headers: { 'Content-Type': 'application/xml' } });
};
