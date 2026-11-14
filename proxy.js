import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";

export async function proxy(request) {
    const { pathname } = request.nextUrl;
    const loginPath = "/adminlogin";

    if (pathname === "/adminlogin.html" || pathname === "/legacy/adminlogin.html") {
        const loginUrl = new URL(loginPath, request.url);
        loginUrl.searchParams.set("next", "admin");
        return NextResponse.redirect(loginUrl);
    }

    if (pathname === "/admin.html" || pathname === "/legacy/admin.html") {
        return NextResponse.redirect(new URL("/admin", request.url));
    }

    if (pathname === "/legacy/admin-content.html" &&
        request.nextUrl.searchParams.get("embedded") !== "1") {
        return NextResponse.redirect(new URL("/admin", request.url));
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) {
        return new NextResponse("Configuration Supabase manquante.", { status: 503 });
    }

    let response = NextResponse.next({ request });
    const supabase = createServerClient(url, anonKey, {
        cookies: {
            getAll() {
                return request.cookies.getAll();
            },
            setAll(cookiesToSet) {
                cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
                response = NextResponse.next({ request });
                cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
            }
        }
    });

    const { data: { user }, error } = await supabase.auth.getUser();
    if (error && error.name !== "AuthSessionMissingError") {
        console.error("Échec de vérification de la session Supabase.", error);
    }

    if (!user) {
        const loginUrl = new URL(loginPath, request.url);
        loginUrl.searchParams.set("next", "admin");
        return NextResponse.redirect(loginUrl);
    }

    const { data: membership, error: roleError } = await supabase
        .from("admin_users")
        .select("user_id")
        .eq("user_id", user.id)
        .maybeSingle();
    if (roleError) {
        console.error("Échec de vérification du rôle administrateur Supabase.", roleError);
        return new NextResponse("Impossible de vérifier les droits d’administration.", { status: 503 });
    }
    if (!membership) {
        const loginUrl = new URL(loginPath, request.url);
        loginUrl.searchParams.set("reason", "not-admin");
        return NextResponse.redirect(loginUrl);
    }

    return response;
}

export const config = {
    matcher: [
        "/admin/:path*",
        "/admin.html",
        "/adminlogin.html",
        "/legacy/admin-content.html",
        "/legacy/admin.html",
        "/legacy/adminlogin.html"
    ]
};
