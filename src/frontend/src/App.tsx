import { Route, Navigate } from 'react-router'
import CatalogRoutes from './catalog/CatalogRoutes'

import SiteHeader from './components/SiteHeader'

import { useAuthSession } from './auth/useAuthSession'

import AuthPage from './auth/AuthPage'
import SongPage from './songs/detail/SongPage'
import SongCatalogPage from './songs/catalog/SongCatalogPage'
import AlbumPage from './albums/details/AlbumPage'
import PerformerCatalogPage from './performers/catalog/PerformerCatalogPage'
import PerformerProfilePage from './performers/PerformerProfilePage'
import AlbumCatalogPage from './albums/catalog/AlbumCatalogPage'

import ModerationPage from './moderation/ModerationPage'
import ModerationRequestPage from './moderation/ModerationRequestPage'

import AdminUsersPage from './admin/AdminUsersPage'

export default function App() {
  const { session, saveSession, logout, loggingOut, message, restoreFailed, restoring } = useAuthSession()

  const canModerate = session?.role === 'Moderator' || session?.role === 'Admin'
  const isAdmin = session?.role === 'Admin'


  if (restoring) {
    return (
      <main className="mx-auto w-full max-w-308 px-4 py-8">
        <p role="status" className="text-muted">Atkuriama sesija…</p>
      </main>
    )
  }

  if (restoreFailed) {
    return (
      <main className="mx-auto w-full max-w-308 px-4 py-8">
        <p role="alert">Nepavyko susisiekti su serveriu ir atkurti sesijos.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-3 text-accent underline underline-offset-4"
        >
          Bandyti dar kartą
        </button>
      </main>
    )
  }

  return (
    <div data-role={session?.role} className="flex min-h-dvh flex-col bg-page font-sans text-ink">
      <SiteHeader 
        canModerate={canModerate}
        isAdmin={isAdmin}
        signedIn={session !== null}
        loggingOut={loggingOut}
        onLogout={logout}
      />

      {message && (
        <p
          role="status"
          className="mx-auto w-full max-w-308 px-4 pt-3 text-sm text-muted"
        >
          {message}
        </p>
      )}

      <CatalogRoutes>
        {/* Dainos */}
        <Route 
          path="/" 
          element={<SongCatalogPage token={session?.token} />} 
        />
        <Route 
          path="/dainos/:songId" 
          element={<SongPage token={session?.token}/>}
        />

        {/* Pateikėjai */}
        <Route 
          path="/pateikejai" 
          element={<PerformerCatalogPage token={session?.token ?? null} />}
        />
        <Route 
          path="/pateikejai/:performerId" 
          element={<PerformerProfilePage token={session?.token} />}
        />

        {/* Albumai */}
        <Route
          path="/albumai"
          element={<AlbumCatalogPage token={session?.token} />}
        />
        <Route
          path="/albumai/:albumId"
          element={<AlbumPage token={session?.token} />}
        />
        
        {/* Moderavimas */}
        <Route path="/moderavimas" element={canModerate
          ? <ModerationPage token={session.token} />
          : <Navigate to={session ? '/' : '/prisijungti'} replace />}
        />
        <Route path="/moderavimas/:requestId" element={canModerate
          ? <ModerationRequestPage token={session.token} />
          : <Navigate to={session ? '/' : '/prisijungti'} replace />}
        />

        {/* Administratorius */}
        <Route
          path="/administravimas/naudotojai"
          element={isAdmin
            ? <AdminUsersPage token={session.token} />
            : <Navigate to={session ? '/' : '/prisijungti'} replace />}
        />


        {/* Autentifikacija */}
        <Route path="/prisijungti" element={ session
            ? <Navigate to="/" replace />
            : <AuthPage key="login" mode="login" onAuthenticated={saveSession} />
          }
        />
        <Route path="/registracija" element={ session
            ? <Navigate to="/" replace />
            : <AuthPage key="register" mode="register" onAuthenticated={saveSession} />
          }
        />
      </CatalogRoutes>

      {/* <footer className="bg-chrome py-4 text-ink">
        <div className="mx-auto w-full max-w-308 px-4">
          Dainynas · Elektroninis folklorinių dainų dainynas
        </div>
      </footer> */}
    </div>
  )
}