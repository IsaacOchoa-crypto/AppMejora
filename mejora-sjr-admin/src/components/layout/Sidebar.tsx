/**
 * Sidebar.tsx
 * Barra lateral fija en azul marino institucional para el Panel de Administración Mejora SJR.
 *
 * Requerimiento US-006 / US-026 / US-027:
 * - "Sidebar fijo azul marino."
 * - Navegación hacia Dashboard Ejecutivo, Personal Municipal, Bandeja de Incidencias (/dashboard/incidencias)
 *   y Administración de Catálogos Municipales (/dashboard/catalogos).
 */

'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Building2,
  LayoutDashboard,
  AlertCircle,
  Database,
  Settings,
  LogOut,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { AuthApiService } from '../../services/api/AuthApiService';

const authService = new AuthApiService();

export const Sidebar: React.FC = () => {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = () => {
    authService.logout();
    router.replace('/login');
  };

  const navItems = [
    { label: 'Dashboard Ejecutivo', href: '/dashboard', icon: LayoutDashboard },
    { label: 'Personal Municipal', href: '/admin/personal', icon: Users },
    { label: 'Incidencias', href: '/dashboard/incidencias', icon: AlertCircle },
    { label: 'Catálogos', href: '/dashboard/catalogos', icon: Database },
    { label: 'Configuración', href: '/dashboard/configuracion', icon: Settings },
  ];

  return (
    <aside className="fixed inset-y-0 left-0 w-64 bg-[#0b132b] border-r border-slate-800 text-slate-300 flex flex-col z-30 shadow-xl">
      {/* 1. Header con Identidad Municipal */}
      <div className="h-16 px-6 flex items-center space-x-3 border-b border-slate-800/80 bg-[#070d1e]">
        <div className="h-10 w-10 rounded-xl bg-white p-1 flex items-center justify-center shadow-md shadow-blue-500/20">
          <img
            src="/images/logo-mejora-sjr.png"
            alt="Logo Mejora SJR"
            className="h-full w-full object-contain"
          />
        </div>
        <div className="flex flex-col">
          <span className="text-sm font-bold text-white tracking-tight">Mejora SJR</span>
          <span className="text-[10px] text-blue-400 font-semibold uppercase tracking-wider">
            San Juan del Río
          </span>
        </div>
      </div>

      {/* 2. Menú de Navegación */}
      <nav className="flex-1 px-3 pt-4 space-y-1 overflow-y-auto">
        <div className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-300">
          Módulos del Sistema
        </div>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all ${
                isActive
                  ? 'bg-blue-600 text-white font-semibold shadow-lg shadow-blue-600/30'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <div className="flex items-center space-x-3">
                <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </div>
            </Link>
          );
        })}
      </nav>

      {/* 4. Footer con Cerrar Sesión */}
      <div className="p-4 border-t border-slate-800/80 bg-[#070d1e]">
        <button
          onClick={handleLogout}
          className="w-full flex items-center justify-center space-x-2 px-3 py-2.5 rounded-xl bg-slate-800/80 hover:bg-red-950/40 text-slate-300 hover:text-red-400 border border-slate-700/60 hover:border-red-800/60 transition-all text-xs font-medium"
        >
          <LogOut className="h-4 w-4" />
          <span>Cerrar Sesión</span>
        </button>
      </div>
    </aside>
  );
};
