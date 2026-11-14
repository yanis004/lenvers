"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useEffect } from "react";

export default function AdminFrame({ supabaseUrl, supabaseAnonKey }) {
    useEffect(() => {
        const url = supabaseUrl || process.env.NEXT_PUBLIC_SUPABASE_URL;
        const anonKey = supabaseAnonKey || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
        if (!url || !anonKey) {
            window.location.replace("/adminlogin");
            return undefined;
        }

        const supabase = createBrowserClient(url, anonKey);
        const handleMessage = async (event) => {
            if (event.origin !== window.location.origin || event.data !== "lenvers-admin-signout") return;
            const { error } = await supabase.auth.signOut();
            if (error) {
                console.error("Échec de déconnexion Supabase.", error);
                return;
            }
            window.location.replace("/adminlogin");
        };
        window.addEventListener("message", handleMessage);
        return () => window.removeEventListener("message", handleMessage);
    }, []);

    return (
        <iframe
            src="/legacy/admin-content.html?embedded=1"
            title="Administration des articles"
            style={{ display: "block", width: "100%", height: "100dvh", border: 0 }}
        />
    );
}
