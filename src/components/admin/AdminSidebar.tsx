"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  ArrowLeft,
  Store,
  MessageSquare,
  Tag,
  FolderTree,
  Users,
  Newspaper,
  ChevronDown,
} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/products", label: "Products", icon: Package },
  { href: "/admin/categories", label: "Categories", icon: FolderTree },
  { href: "/admin/orders", label: "Orders", icon: ShoppingCart },
  { href: "/admin/customers", label: "Customers", icon: Users },
  { href: "/admin/blog", label: "Blog & SEO", icon: Newspaper },
  { href: "/admin/coupons", label: "Offers", icon: Tag },
  { href: "/admin/reviews", label: "Reviews", icon: MessageSquare },
  { href: "/admin/inquiries", label: "Inquiries", icon: MessageSquare },
];

export function AdminSidebar() {
  const pathname = usePathname();

  return (
    <aside className="flex min-h-screen w-14 shrink-0 flex-col bg-gray-900 text-gray-300 md:w-64">
      <div className="hidden border-b border-gray-800 p-6 md:block">
        <Link href="/admin" className="text-xl font-display font-bold text-white">
          BOHOBLOCKPRINTED
        </Link>
        <p className="text-xs text-gray-500 mt-1 uppercase tracking-wider">Admin Panel</p>
      </div>

      <nav className="flex-1 space-y-1 p-2 md:p-4">
        {NAV.map((item) => {
          const isActive = item.exact
            ? pathname === item.href
            : pathname.startsWith(item.href);
          const Icon = item.icon;

          return (
            <div key={item.href}>
              <Link
                href={item.href}
                aria-label={item.label}
                aria-current={pathname === item.href ? "page" : undefined}
                title={item.label}
                className={cn(
                  "flex items-center justify-center gap-3 rounded-lg py-3 text-sm font-medium transition-colors md:justify-start md:px-4",
                  isActive ? "bg-brand-600 text-white" : "hover:bg-gray-800 hover:text-white"
                )}
              >
                <Icon size={18} />
                <span className="hidden md:inline">{item.label}</span>
                {item.href === "/admin/blog" && <ChevronDown size={14} className="ml-auto hidden md:block" aria-hidden="true" />}
              </Link>
              {item.href === "/admin/blog" && isActive && (
                <div className="mb-2 mt-1 hidden space-y-1 pl-5 md:block">
                  <Link href="/admin/blog" aria-current={pathname === "/admin/blog" ? "page" : undefined} className="block rounded-lg px-4 py-2 text-xs font-medium hover:bg-gray-800 aria-[current=page]:bg-gray-800 aria-[current=page]:text-white">All Blogs</Link>
                  <Link href="/admin/blog/new" aria-current={pathname === "/admin/blog/new" ? "page" : undefined} className="block rounded-lg px-4 py-2 text-xs font-medium hover:bg-gray-800 aria-[current=page]:bg-gray-800 aria-[current=page]:text-white">Add New Blog</Link>
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="space-y-1 border-t border-gray-800 p-2 md:p-4">
        <Link
          href="/"
          aria-label="View Store"
          className="flex items-center justify-center gap-3 rounded-lg py-3 text-sm transition-colors hover:bg-gray-800 hover:text-white md:justify-start md:px-4"
        >
          <Store size={18} />
          <span className="hidden md:inline">View Store</span>
        </Link>
        <Link
          href="/"
          aria-label="Back to Site"
          className="flex items-center justify-center gap-3 rounded-lg py-3 text-sm text-gray-500 transition-colors hover:text-white md:justify-start md:px-4"
        >
          <ArrowLeft size={18} />
          <span className="hidden md:inline">Back to Site</span>
        </Link>
      </div>
    </aside>
  );
}

