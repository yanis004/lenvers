import { after } from "next/server";
import { requireAdmin } from "../../../../lib/supabase/server";
import { purgeSiteCache } from "../../../../lib/purge-cache";
import { searchFreePhotos, isFreeImageUrl } from "../../../../lib/free-photos";
import { freePhotoFor } from "../../../../lib/news/generate";

export const maxDuration = 60;

// Recherche manuelle d'une photo libre (éditeur d'article).
export async function GET(request) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const query = new URL(request.url).searchParams.get("q") || "";
    if (!query.trim()) return Response.json({ error: "Écris ce que la photo doit montrer." }, { status: 400 });
    const found = await searchFreePhotos(query);
    if (!found.results.length && found.errors.length) {
        return Response.json({ error: `Banques de photos injoignables : ${found.errors.join(" ; ")}` }, { status: 502 });
    }
    return Response.json(found);
}

// Remplacement des photos reprises d'autres médias, par petits lots (l'administration rappelle
// la route tant qu'il en reste). dryRun : propose sans rien enregistrer.
export async function POST(request) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const body = await request.json().catch(() => ({}));
    const dryRun = body.dryRun === true;
    const limit = Math.min(Math.max(Number.parseInt(body.limit, 10) || 3, 1), 6);
    const skip = new Set(Array.isArray(body.skip) ? body.skip.map(String) : []);
    const startedAt = Date.now();

    const { data: rows, error } = await auth.supabase.from("articles")
        .select("slug,title,deck,category,category_key,image_url")
        .order("published_at", { ascending: false })
        .limit(1000);
    if (error) {
        console.error("Photos libres : articles illisibles.", error);
        return Response.json({ error: "Articles illisibles pour le moment." }, { status: 503 });
    }
    const { data: categories } = await auth.supabase.from("categories").select("slug,title,image_url");
    const categoryBySlug = new Map((categories || []).map((category) => [category.slug, category]));

    const todo = rows.filter((row) => !isFreeImageUrl(row.image_url) && !skip.has(row.slug));
    if (body.countOnly === true) return Response.json({ total: todo.length });
    const used = new Set(rows.map((row) => row.image_url));
    const done = [];
    for (const row of todo) {
        if (done.length >= limit || Date.now() - startedAt > 20000) break;
        const category = categoryBySlug.get(row.category_key);
        const photo = await freePhotoFor({
            supabase: auth.supabase,
            title: row.title,
            deck: row.deck,
            categoryTitle: category?.title || row.category,
            exclude: used
        });
        const change = photo
            ? { image_url: photo.url, image_alt: `Photo d’illustration${photo.description ? ` : ${photo.description}` : ""}`.slice(0, 180), image_credit: photo.credit }
            : { image_url: category?.image_url, image_alt: `Illustration de la rubrique ${category?.title || row.category}`.slice(0, 180), image_credit: null };
        if (!change.image_url) {
            done.push({ slug: row.slug, title: row.title, error: "Aucune photo libre trouvée et rubrique sans image." });
            continue;
        }
        used.add(change.image_url);
        if (!dryRun) {
            const { error: updateError } = await auth.supabase.from("articles")
                .update({ ...change, updated_at: new Date().toISOString() })
                .eq("slug", row.slug);
            if (updateError) {
                console.error(`Photo libre de « ${row.slug} » non enregistrée.`, updateError);
                done.push({ slug: row.slug, title: row.title, error: "Enregistrement refusé." });
                continue;
            }
        }
        done.push({
            slug: row.slug,
            title: row.title,
            image: change.image_url,
            thumb: photo?.thumb || change.image_url,
            credit: change.image_credit || "Image de la rubrique",
            page: photo?.page || "",
            query: photo?.query || ""
        });
    }
    const handled = done.filter((item) => !item.error).length;
    // Photos d'articles remplacées : cache vidé pour que les nouvelles s'affichent tout de suite.
    if (!dryRun && handled) after(() => purgeSiteCache());
    return Response.json({
        dryRun,
        done,
        remaining: Math.max(0, todo.length - (dryRun ? 0 : handled)),
        total: todo.length
    });
}
