import { useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { LogOut } from "lucide-react"
import { useConfirm } from "@/components/confirm"
import { Button } from "@/components/ui/button"
import { signOutSafely } from "@/cpd/account"
import { useI18n } from "@/i18n"

/**
 * Sign out, after a confirmation, without losing a record (SPEC CPT-34).
 * `compact`: the round icon button of the header, beside the theme switch.
 */
export function SignOutButton({ compact = false, quiet = false, className }: { readonly compact?: boolean; /** A link rather than a button, where signing out is not what the screen is for. */ readonly quiet?: boolean; readonly className?: string | undefined }) {
  const { t } = useI18n()
  const confirm = useConfirm()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const signOut = async () => {
    if (!(await confirm({ title: t("home.signOut"), body: t("home.signOutConfirm"), confirmLabel: t("home.signOut") }))) return
    await signOutSafely(queryClient)
    void navigate({ to: "/" })
  }
  if (compact)
    return (
      <Button variant="outline" size="icon-sm" className={className} aria-label={t("home.signOut")} title={t("home.signOut")} onClick={() => void signOut()}>
        <LogOut />
      </Button>
    )
  return (
    <Button variant={quiet ? "ghost" : "outline"} className={className} onClick={() => void signOut()}>
      <LogOut />
      {t("home.signOut")}
    </Button>
  )
}
