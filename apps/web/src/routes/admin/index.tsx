import { createFileRoute, Navigate } from "@tanstack/react-router"

/** The inventory overview will live here (SPEC ADM-10); until then, the card list. */
export const Route = createFileRoute("/admin/")({ component: () => <Navigate to="/admin/cards" /> })
