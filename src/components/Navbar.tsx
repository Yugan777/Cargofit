import { Link, useLocation } from 'react-router-dom';
import { Package, BarChart3, Box, Layers, Upload, IndianRupee, FileDown } from 'lucide-react';

const navItems = [
  { to: '/', label: 'Home', icon: Package },
  { to: '/import', label: 'Import', icon: Upload },
  { to: '/cargo', label: 'Cargo Input', icon: Layers },
  { to: '/results', label: 'Results', icon: BarChart3 },
  { to: '/visualize', label: '3D View', icon: Box },
  { to: '/costs', label: 'Costs', icon: IndianRupee },
  { to: '/export', label: 'Export', icon: FileDown },
];

export default function Navbar() {
  const location = useLocation();

  return (
    <nav style={{
      position: 'fixed', top: 0, left: 0, right: 0, zIndex: 100,
      background: 'rgba(5, 10, 20, 0.85)',
      backdropFilter: 'blur(20px)',
      borderBottom: '1px solid rgba(255,255,255,0.06)',
    }}>
      <div style={{
        maxWidth: '1280px', margin: '0 auto',
        padding: '0 24px',
        display: 'flex', alignItems: 'center',
        justifyContent: 'space-between', height: '64px',
      }}>
        {/* Logo */}
        <Link to="/" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{
            width: '36px', height: '36px',
            background: 'linear-gradient(135deg, #00d4ff, #00ff88)',
            borderRadius: '10px',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '18px',
          }}>📦</div>
          <span style={{
            fontFamily: "'Space Grotesk', sans-serif",
            fontWeight: 700, fontSize: '1.15rem', color: '#f0f4ff',
          }}>
            Cargo<span style={{ color: '#00d4ff' }}>Fit</span> AI
          </span>
        </Link>

        {/* Nav links */}
        <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
          {navItems.map(({ to, label, icon: Icon }) => {
            const active = location.pathname === to;
            return (
              <Link
                key={to}
                to={to}
                className={`nav-link ${active ? 'active' : ''}`}
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <Icon size={15} />
                <span className="hide-mobile">{label}</span>
              </Link>
            );
          })}
        </div>

        {/* Status badge */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: '8px',
          background: 'rgba(0, 255, 136, 0.08)',
          border: '1px solid rgba(0, 255, 136, 0.2)',
          borderRadius: '20px', padding: '6px 14px',
        }}>
          <div className="pulse-dot" style={{
            width: '7px', height: '7px', borderRadius: '50%',
            background: '#00ff88',
          }} />
          <span style={{ color: '#00ff88', fontSize: '0.78rem', fontWeight: 600 }}>LIVE</span>
        </div>
      </div>
    </nav>
  );
}
