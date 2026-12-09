import { readFile, writeFile } from "node:fs/promises";
import vm from "node:vm";

const fullSource = await readFile(new URL("../public/legacy/data.js", import.meta.url), "utf8");
// Only the static data (mediaData, defaultHomeArticles) is needed. Everything after
// `installSiteData` is browser-only code (DOM, storage, fetch) that cannot run in Node.
const cutAt = fullSource.indexOf("function installSiteData");
if (cutAt === -1) throw new Error("public/legacy/data.js changed: could not find the end of the static data block.");
const source = fullSource.slice(0, cutAt);
const context = {
    window: { localStorage: { getItem: () => null, setItem: () => {} } },
    document: { addEventListener: () => {} },
    console: { error: () => {} }
};
vm.createContext(context);
vm.runInContext(
    `${source}\nglobalThis.__seed = { categories: mediaData, featured: defaultHomeArticles };`,
    context
);

const { categories, featured } = context.__seed;
const featuredBySlug = new Map(featured.map((article, index) => [
    article.slug,
    { ...article, sortOrder: index, isFeatured: true }
]));
const seenSlugs = new Set();
const sqlString = (value) => `'${String(value ?? "").replaceAll("'", "''")}'`;
const jsonb = (value) => `${sqlString(JSON.stringify(value ?? null))}::jsonb`;
const slugify = (value) => value.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const categoryRows = Object.entries(categories).map(([slug, category], index) => ({
    slug,
    title: category.titre,
    subMenu: category.sousMenu || [],
    citation: category.citation,
    signature: category.signature,
    imageUrl: category.image,
    repereTitle: category.reperes.titre,
    repereDesc: category.reperes.desc,
    repereLinks: category.reperes.liens || [],
    sortOrder: index
}));

const articleRows = [];
for (const [categoryKey, category] of Object.entries(categories)) {
    for (const [index, item] of category.articles.entries()) {
        const slug = item.slug || slugify(item.titre) || "article";
        const featuredItem = featuredBySlug.get(slug);
        const baseSlug = slug;
        let suffix = 2;
        let uniqueSlug = slug;
        while (seenSlugs.has(uniqueSlug)) {
            uniqueSlug = `${baseSlug}-${suffix}`;
            suffix += 1;
        }
        seenSlugs.add(uniqueSlug);

        articleRows.push({
            slug: uniqueSlug,
            categoryKey,
            category: item.categorie || category.titre,
            type: item.type || "Article",
            title: item.titre,
            deck: item.desc || "",
            imageUrl: featuredItem?.image || category.image,
            imageAlt: featuredItem?.alt || `Illustration de la rubrique ${category.titre}`,
            sections: featuredItem?.sections || [
                {
                    titre: "À retenir",
                    paragraphes: [item.desc || ""]
                }
            ],
            isFeatured: Boolean(featuredItem),
            sortOrder: featuredItem?.sortOrder ?? index
        });
    }
}

const categoriesSql = categoryRows.map((row) =>
    `(${sqlString(row.slug)}, ${sqlString(row.title)}, ${jsonb(row.subMenu)}, ${sqlString(row.citation)}, ${sqlString(row.signature)}, ${sqlString(row.imageUrl)}, ${sqlString(row.repereTitle)}, ${sqlString(row.repereDesc)}, ${jsonb(row.repereLinks)}, ${row.sortOrder})`
).join(",\n");

const articlesSql = articleRows.map((row) =>
    `(${sqlString(row.slug)}, ${sqlString(row.categoryKey)}, ${sqlString(row.category)}, ${sqlString(row.type)}, ${sqlString(row.title)}, ${sqlString(row.deck)}, ${sqlString(row.imageUrl)}, ${sqlString(row.imageAlt)}, ${jsonb(row.sections)}, true, ${row.isFeatured}, ${row.sortOrder})`
).join(",\n");

const output = `-- Generated from public/legacy/data.js. Re-run: npm run supabase:seed:generate
begin;

insert into public.categories
    (slug, title, sub_menu, citation, signature, image_url, repere_title, repere_desc, repere_links, sort_order)
values
${categoriesSql}
on conflict (slug) do update set
    title = excluded.title,
    sub_menu = excluded.sub_menu,
    citation = excluded.citation,
    signature = excluded.signature,
    image_url = excluded.image_url,
    repere_title = excluded.repere_title,
    repere_desc = excluded.repere_desc,
    repere_links = excluded.repere_links,
    sort_order = excluded.sort_order,
    updated_at = now();

insert into public.articles
    (slug, category_key, category, type, title, deck, image_url, image_alt, sections, is_published, is_featured, sort_order)
values
${articlesSql}
on conflict (slug) do update set
    category_key = excluded.category_key,
    category = excluded.category,
    type = excluded.type,
    title = excluded.title,
    deck = excluded.deck,
    image_url = excluded.image_url,
    image_alt = excluded.image_alt,
    sections = excluded.sections,
    is_published = excluded.is_published,
    is_featured = excluded.is_featured,
    sort_order = excluded.sort_order,
    updated_at = now();

commit;
`;

await writeFile(new URL("./seed.sql", import.meta.url), output, "utf8");
console.log(`Generated Supabase seed for ${categoryRows.length} categories and ${articleRows.length} articles.`);
