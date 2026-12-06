import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import { ArrowRight, Wrench, Gauge, ShieldCheck, Menu, X, Upload, LockKeyhole, Trash2, Check, XCircle, Phone, MapPin, Clock, ChevronDown, ImagePlus, LogOut } from 'lucide-react';
import './styles.css?v=3';

const LOGO_URL = 'https://i.postimg.cc/xCpRKkKx/d5a0e7fe-0b5f-4e47-9069-1714a645ffd1-Picsart-Background-Remover.png';
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;



function App() {
  const [loading, setLoading] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [page, setPage] = useState('home');
  const [notice, setNotice] = useState('');
  const [session, setSession] = useState(null);
  const [pending, setPending] = useState([]);
  const [published, setPublished] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [siteBackgrounds, setSiteBackgrounds] = useState({
  hero: '',
  showroom: ''
});

useEffect(() => {
  if (!supabase) return;

  async function loadSiteBackgrounds() {
    const { data, error } = await supabase
      .from('site_settings')
      .select('key, value')
      .in('key', ['hero', 'showroom']);

    if (error) {
      console.error('Could not load website backgrounds:', error);
      return;
    }

    const backgrounds = { hero: '', showroom: '' };

    data?.forEach(item => {
      backgrounds[item.key] = item.value || '';
    });

    setSiteBackgrounds(backgrounds);
  }

  loadSiteBackgrounds();
}, []);

async function uploadBackground(type, file) {
  if (!supabase || !file) return;

  if (!file.type.startsWith('image/')) {
    setNotice('Please select an image file.');
    return;
  }

  if (file.size > 8 * 1024 * 1024) {
    setNotice('Image must be smaller than 8MB.');
    return;
  }

  try {
    const path = `${type}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '-')}`;

    const { error: uploadError } = await supabase.storage
      .from('site-backgrounds')
      .upload(path, file);

    if (uploadError) throw uploadError;

    const { data } = supabase.storage
      .from('site-backgrounds')
      .getPublicUrl(path);

    const { error: saveError } = await supabase
      .from('site_settings')
      .upsert({ key: type, value: data.publicUrl });

    if (saveError) throw saveError;

    setSiteBackgrounds(previous => ({
      ...previous,
      [type]: data.publicUrl
    }));

    setNotice('Website background updated successfully.');
  } catch (error) {
    setNotice(error.message || 'Background upload failed.');
  }

  setTimeout(() => setNotice(''), 5000);
}
  
  useEffect(() => {
    const timer = setTimeout(() => setLoading(false), 850);
    if (supabase) {
      supabase.auth.getSession().then(({ data }) => setSession(data.session));
      const { data: listener } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
      return () => { clearTimeout(timer); listener.subscription.unsubscribe(); };
    }
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
  loadGallery();
  loadEmployees();
}, [session, page]);

  async function loadGallery() {
    if (!supabase) return;
    const { data: live } = await supabase.from('vehicles').select('*').eq('status', 'approved').order('created_at', { ascending: false });
    if (live) {
      const withImages = live.map(v => {
        const firstPath = v.photo_paths?.[0];
        if (!firstPath) return { ...v, imageUrl: null };

        // External image links are used directly; older Supabase storage paths
        // continue to work as before.
        if (/^https?:\/\//i.test(firstPath)) {
          return { ...v, imageUrl: firstPath };
        }

        const { data } = supabase.storage.from('vehicle-photos').getPublicUrl(firstPath);
        return { ...v, imageUrl: data?.publicUrl || null };
      });
      setPublished(withImages);
    }
    if (session) {
      const { data: waiting } = await supabase.from('vehicles').select('*').eq('status', 'pending').order('created_at', { ascending: true });
      setPending(waiting || []);
    }
  }

async function loadEmployees() {
  if (!supabase) return;

  const { data, error } = await supabase
    .from('employees')
    .select('*')
    .order('display_order', { ascending: true });

  if (error) {
    console.error('Error loading employees:', error);
    return;
  }

  setEmployees(data || []);
}
  
  function go(to) { setPage(to); setMenuOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  async function copyPhone(phone) {
    try { await navigator.clipboard.writeText(phone); setNotice('Phone number copied!'); }
    catch { setNotice('Please copy this number: ' + phone); }
    setTimeout(() => setNotice(''), 2600);
  }

  async function submitVehicle(e) {
    e.preventDefault();
    const formElement = e.currentTarget;
    if (!supabase) return setNotice('Website setup is not complete yet. Please try again later.');

    const form = new FormData(e.currentTarget);
    const photoUrl = String(form.get('photo_url') || '').trim();

    try {
      const parsedUrl = new URL(photoUrl);
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) throw new Error();
    } catch {
      return setNotice('Please enter a valid public photograph URL starting with https://');
    }

    setSubmitting(true);
    try {
      // Save the public image URL in photo_paths. No storage upload is needed.
      const vehicleId = crypto.randomUUID();
      const { error } = await supabase.from('vehicles').insert({
        id: vehicleId,
        customer_name: form.get('customer_name').trim(),
        vehicle_make_model: form.get('make_model').trim(),
        vehicle_year: form.get('year') || null,
        description: form.get('description').trim(),
        status: 'pending',
        photo_paths: [photoUrl]
      });

      if (error) throw error;

      formElement.reset();
      setNotice('Thanks! Your vehicle has been submitted and will appear after manager approval.');
    } catch (err) {
      setNotice(err.message || 'Sorry, your submission could not be sent.');
    } finally {
      setSubmitting(false);
      setTimeout(() => setNotice(''), 6000);
    }
  }

  async function signIn(e) {
  e.preventDefault();

  if (!supabase) {
    return setNotice('Connect Supabase first.');
  }

  const f = new FormData(e.currentTarget);
  setLoginBusy(true);

  try {
    const { data, error } = await supabase.functions.invoke('manager-login', {
      body: {
        username: f.get('username'),
        password: f.get('password')
      }
    });

    if (error) throw error;

    if (!data?.access_token || !data?.refresh_token) {
      throw new Error(data?.error || 'Manager login failed.');
    }

    const { error: sessionError } = await supabase.auth.setSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token
    });

    if (sessionError) throw sessionError;

    setNotice('Manager signed in');
    go('manager');
  } catch (error) {
    setNotice(error.message || 'Login failed. Check your details.');
  } finally {
    setLoginBusy(false);
  }
}

  async function moderate(id, status) {
    const { error } = await supabase.from('vehicles').update({ status }).eq('id', id);
    if (!error) { setNotice(status === 'approved' ? 'Vehicle approved' : 'Submission rejected'); loadGallery(); }
    else setNotice(error.message);
    setTimeout(() => setNotice(''), 3000);
  }
  async function removeVehicle(id) {
    if (!window.confirm('Permanently delete this vehicle and its uploaded photos?')) return;
    const item = [...pending, ...published].find(v => v.id === id);
    // Only remove actual Supabase storage paths. External image URLs are not files in our bucket.
    const storagePaths = (item?.photo_paths || []).filter(path => !/^https?:\/\//i.test(path));
    if (storagePaths.length) await supabase.storage.from('vehicle-photos').remove(storagePaths);
    const { error } = await supabase.from('vehicles').delete().eq('id', id);
    if (!error) { setNotice('Vehicle deleted'); loadGallery(); } else setNotice(error.message);
    setTimeout(() => setNotice(''), 3000);
  }

    async function saveEmployee(formData, employeeId) {
    if (!supabase) return setNotice('Database connection unavailable.');

    try {
            let photoPath = formData.photo_path || null;

      if (formData.photoFile) {
        const file = formData.photoFile;

        if (!file.type.startsWith('image/') || file.size > 8 * 1024 * 1024) {
          throw new Error('Please choose an image smaller than 8MB.');
        }

        const path = `${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '-')}`;

        const { error: uploadError } = await supabase.storage
          .from('employee-photos')
          .upload(path, file, { contentType: file.type });

        if (uploadError) throw uploadError;

        photoPath = path;
      }
      const displayOrder = Number(formData.display_order);

if (!Number.isInteger(displayOrder) || displayOrder < 1) {
  throw new Error('Display order must be a whole number starting at 1.');
}

const employee = {
  name: formData.name.trim(),
  job_title: formData.job_title.trim(),
  phone: formData.phone.trim(),
  photo_path: photoPath,
  display_order: displayOrder,
  is_active: formData.is_active
};

      let result;

      if (employeeId) {
        result = await supabase
          .from('employees')
          .update(employee)
          .eq('id', employeeId);
      } else {
        result = await supabase
          .from('employees')
          .insert(employee);
      }

      if (result.error) throw result.error;

      await loadEmployees();
      setNotice(employeeId ? 'Employee updated.' : 'Employee added.');
    } catch (error) {
      setNotice(error.message || 'Could not save employee.');
    }

    setTimeout(() => setNotice(''), 4000);
  }

async function removeEmployee(person) {
  if (!supabase) return;

  const confirmed = window.confirm(`Delete ${person.name} from the team?`);
  if (!confirmed) return;

  try {
    const { error } = await supabase
      .from('employees')
      .delete()
      .eq('id', person.id);

    if (error) throw error;

    if (person.photo_path) {
      const { error: photoError } = await supabase.storage
        .from('employee-photos')
        .remove([person.photo_path]);

      if (photoError) console.error('Could not delete employee photo:', photoError);
    }

    await loadEmployees();
    setNotice('Employee deleted.');
  } catch (error) {
    setNotice(error.message || 'Could not delete employee.');
  }

  setTimeout(() => setNotice(''), 4000);
}

  
  
  async function signOut() { await supabase.auth.signOut(); go('home'); }

  if (loading) return <div className="loader"><img src={LOGO_URL} alt="Skywheels" /><div className="loader-line"><span /></div></div>;

  return <>
    <header className="header">
      <button className="brand" onClick={() => go('home')} aria-label="Skywheels home"><img src={LOGO_URL} alt="Skywheels logo" /></button>
      <button className="menu-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle menu">{menuOpen ? <X/> : <Menu/>}</button>
      <nav className={menuOpen ? 'nav open' : 'nav'}>
        <button className={page === 'home' ? 'active' : ''} onClick={() => go('home')}>Home</button>
        <button className={page === 'gallery' ? 'active' : ''} onClick={() => go('gallery')}>Customer gallery</button>
        <button className={page === 'team' ? 'active' : ''} onClick={() => go('team')}>Our team</button>
        <button className="nav-cta" onClick={() => go('submit')}>Submit your vehicle <ArrowRight size={16}/></button>
      </nav>
    </header>

    <main>
      {page === 'home' && <Home go={go} siteBackgrounds={siteBackgrounds}/>}
      {page === 'gallery' && <Gallery vehicles={published} go={go} configured={!!supabase}/>}
      {page === 'submit' && <Submit onSubmit={submitVehicle} busy={submitting} configured={!!supabase}/>}
      {page === 'team' && (
  <Team
    staff={employees
      .filter(person => person.is_active)
      .map(person => ({
        name: person.name,
        role: person.job_title,
        phone: person.phone,
        image: person.photo_path
          ? supabase.storage.from('employee-photos').getPublicUrl(person.photo_path).data.publicUrl
          : ''
      }))}
    copyPhone={copyPhone}
  />
)}
      {page === 'login' && <Login onSubmit={signIn} busy={loginBusy} configured={!!supabase}/>}
      {page === 'manager' && (session ? <Manager pending={pending} published={published} employees={employees} removeEmployee={removeEmployee} setEmployees={setEmployees} saveEmployee={saveEmployee} moderate={moderate} remove={removeVehicle} signOut={signOut} siteBackgrounds={siteBackgrounds} uploadBackground={uploadBackground}/> : <Login onSubmit={signIn} busy={loginBusy} configured={!!supabase}/>)}
    </main>

    <footer className="footer">
      <div className="footer-main"><img src={LOGO_URL} alt="Skywheels" /><p>Keeping you moving.</p><div className="footer-links"><button onClick={() => go('home')}>Home</button><button onClick={() => go('gallery')}>Gallery</button><button onClick={() => go('team')}>Our team</button><button onClick={() => go('login')}>Manager login</button></div></div>
      <div className="footer-bottom"><span>© {new Date().getFullYear()} Skywheels. All rights reserved.</span><span>Built for the road ahead.</span></div>
    </footer>
    {notice && <div className="toast" role="status">{notice}</div>}
  </>;
}

function Home({ go, siteBackgrounds }) {
  return <>
    <section
  className="hero"
  style={siteBackgrounds.hero ? {
    backgroundImage: `url("${siteBackgrounds.hero}")`
  } : undefined}
>
      <div className="hero-shade"/>
      <div className="hero-content"><span className="eyebrow">SKYWHEELS • AUTOMOTIVE CARE</span><h1>KEEPING YOU<br/><em>MOVING.</em></h1><p>Professional vehicle care, honest advice and a team that puts your car first.</p><div className="hero-actions"><button className="button primary" onClick={() => go('submit')}>Share your vehicle <ArrowRight size={17}/></button><button className="button ghost" onClick={() => go('gallery')}>Explore the gallery</button></div></div>
      <div className="hero-bottom"><span>CARE • CRAFT • CONFIDENCE</span><span>SCROLL TO DISCOVER <ChevronDown size={15}/></span></div>
    </section>
    <section className="intro section-wrap"><div><span className="eyebrow">WELCOME TO SKYWHEELS</span><h2>More than a<br/><em>garage.</em></h2></div><div className="intro-copy">

  <p>
  <h3>Skywheels began its journey as Flywheels</h3>
  </p>

  <p>
    A garage located beside Sandy Shores Airport. I originally joined the business simply looking for a way to earn an income.As time went on, I noticed there were plenty of people looking for work, but the owner was rarely around. I reached out and asked whether I could bring some new people into the business. He explained that he no longer had the time to look after the place properly and, to my surprise, asked if I wanted to take it over.
  </p>

  <p>
    I was hesitant at first, but decided to take the opportunity. Just like that, Flywheels became mine, completely free of charge! In June 2022, I received approval for the premises licence.
  </p>

  <h3>A new name, a new chapter</h3>
  <p>
    With encouragement from friends and family, I eventually decided it was time for a name change. Despite what some might think, Skywheels wasn't named after me. The name was inspired by its original location right beside the airport.
  </p>

  <h3>Finding our home</h3>
  <p>
    When plans to redevelop Sandy Shores Airport meant the garage had to move, we relocated to the western side of Sandy Shores. Then, in 2026, another town improvement project meant another move was needed. Once again, we embraced the change. Today, this is where Skywheels calls home.
  </p>

  <h3>And we're just getting started.</h3>
  <p>
    I've been proud to serve Sandy Shores as a business owner and mechanic for over four years. I'm grateful for everyone who has been part of the journey, and I have no plans of going anywhere anytime soon.
  </p>

  <p><strong>— Skyler Mercer</strong></p>
</div>
</section>
    <section className="feature-band"><div className="feature"><Wrench/><h3>Skilled workmanship</h3><p>Care and attention in every job.</p></div><div className="feature"><Gauge/><h3>Customer-first service</h3><p>Clear communication at every step.</p></div><div className="feature"><ShieldCheck/><h3>Trust you can rely on</h3><p>Putting your vehicle and confidence first.</p></div></section>
    <section className="gallery-promo"><div><span className="eyebrow">THE SKYWHEELS COMMUNITY</span><h2>YOUR CAR.<br/><em>OUR GALLERY.</em></h2><p>Show off your pride and joy. Send us your vehicle and, once approved, it could feature in our customer gallery.</p><button className="button primary" onClick={() => go('submit')}>Submit your vehicle <ArrowRight size={17}/></button></div><div className="promo-photo" style={siteBackgrounds.showroom ? { backgroundImage: `url("${siteBackgrounds.showroom}")`, backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: 'center' } : undefined}/></section>
    <section className="cta-strip"><div><span className="eyebrow">GET TO KNOW US</span><h2>Meet the people behind Skywheels.</h2></div><button className="button ghost" onClick={() => go('team')}>Meet our team <ArrowRight size={17}/></button></section>
  </>;
}

function Gallery({ vehicles, go, configured }) {
  return <PageHero eyebrow="THE SKYWHEELS COMMUNITY" title={<>CUSTOMER<br/><em>GALLERY.</em></>} description="A showcase of the vehicles and people that make the Skywheels community special.">
    <div className="gallery-toolbar"><span>{vehicles.length} {vehicles.length === 1 ? 'VEHICLE' : 'VEHICLES'} FEATURED</span><button className="button primary" onClick={() => go('submit')}>Submit yours <ArrowRight size={16}/></button></div>
    {!configured ? <div className="empty-state"><ImagePlus size={35}/><h3>Gallery coming soon</h3><p>The gallery will appear here once the website database is connected.</p></div> : vehicles.length ? <div className="vehicle-grid">{vehicles.map(v => <article className="vehicle-card" key={v.id}>{v.imageUrl ? <img src={v.imageUrl} alt={v.vehicle_make_model}/> : <div className="vehicle-placeholder"><Wrench/></div>}<div className="vehicle-info"><span>{v.vehicle_year || 'SKYWHEELS CUSTOMER'}</span><h3>{v.vehicle_make_model}</h3><p>{v.description}</p></div></article>)}</div> : <div className="empty-state"><ImagePlus size={35}/><h3>Be the first to feature your vehicle</h3><p>Customer vehicles will appear here after manager approval.</p><button className="button primary" onClick={() => go('submit')}>Submit your vehicle</button></div>}
  </PageHero>;
}

function Submit({ onSubmit, busy, configured }) {
  return <PageHero eyebrow="JOIN THE COMMUNITY" title={<>SHOW US YOUR<br/><em>PRIDE & JOY.</em></>} description="Send us your vehicle details and a few photos. A Skywheels manager will review your submission before it appears in the public gallery.">
    <form className="form-card" onSubmit={onSubmit}>
      <div className="form-heading"><h3>Vehicle submission</h3><span>All fields marked * are required</span></div>
      {!configured && <p className="setup-warning">The site owner must connect the database before submissions can be received.</p>}
      <div className="form-grid"><label>Your name *<input name="customer_name" required maxLength="80" placeholder=""/></label><label>Vehicle make & model *<input name="make_model" required maxLength="100" placeholder=""/></label><label className="full">Tell us about your vehicle<textarea name="description" rows="4" maxLength="700" placeholder=""/></label><label className="full upload-label">
  <span>Vehicle photograph URL *</span>
  <input
    name="photo_url"
    type="url"
    required
    placeholder="https://example.com/my-vehicle.png"
  />
  <small>Paste a direct, publicly accessible link to a JPG, PNG or WebP image.</small>
</label></div>
      <label className="consent"><input type="checkbox" required/> I confirm I have permission to submit these photographs and agree that approved images and vehicle details may be displayed in the Skywheels public gallery.</label>
      <button className="button primary submit-button" disabled={busy || !configured}>{busy ? 'Sending submission…' : 'Send for approval'} <ArrowRight size={17}/></button>
      <p className="privacy-note">Please do not include personal details, number plates or images you do not have permission to share.</p>
    </form>
  </PageHero>;
}

function Team({ staff, copyPhone }) {
  return <PageHero eyebrow="THE PEOPLE BEHIND THE WORK" title={<>MEET THE<br/><em>TEAM.</em></>} description="Get to know the people who help keep Skywheels moving.">
    <div className="team-grid">{staff.map((person, i) => <article className="team-card" key={i}><div className="team-photo">{person.image ? <img src={person.image} alt={person.name}/> : <div className="team-initial">{person.name.split(' ').map(x => x[0]).join('')}</div>}</div><div className="team-info"><span>{person.role}</span><h3>{person.name}</h3><button className="phone-copy" onClick={() => copyPhone(person.phone)}><Phone size={15}/>{person.phone}<span>Copy number</span></button></div></article>)}</div>
  </PageHero>;
}

function Login({ onSubmit, busy, configured }) {
  return <PageHero eyebrow="RESTRICTED ACCESS" title={<>MANAGER<br/><em>LOGIN.</em></>} description="The private Skywheels management area. Access is reserved for authorised managers.">
    <form className="login-card" onSubmit={onSubmit}><div className="login-icon"><LockKeyhole/></div><h3>Manager access</h3><label>Username<input name="username" type="text" autoComplete="username" required placeholder="manager.skywheels" defaultValue="manager.skywheels"/></label><label>Password<input name="password" type="password" autoComplete="current-password" required placeholder="Password"/></label><button className="button primary submit-button" disabled={busy || !configured}>{busy ? 'Signing in…' : 'Sign in securely'} <ArrowRight size={17}/></button>{!configured && <p className="setup-warning">Manager login becomes available after Supabase is configured.</p>}</form>
  </PageHero>;
}

function Manager({ pending, published, employees, removeEmployee, setEmployees, saveEmployee, moderate, remove, signOut, siteBackgrounds, uploadBackground }) {
    const [editingEmployee, setEditingEmployee] = useState(null);
  const nextDisplayOrder = employees.length
  ? Math.max(...employees.map(person => Number(person.display_order) || 0)) + 1
  : 1;
  return <PageHero eyebrow="PRIVATE MANAGEMENT" title={<>MANAGER<br/><em>DASHBOARD.</em></>} description="Review customer submissions and manage the vehicles shown in the public gallery.">
    <div className="manager-top"><div><strong>{pending.length}</strong><span>Pending review</span></div><div><strong>{published.length}</strong><span>Published vehicles</span></div><button className="button ghost" onClick={signOut}><LogOut size={16}/> Sign out</button></div>
    <div className="website-appearance">
  <h3 className="admin-section-title">Website Appearance</h3>
  <p className="placeholder-note">
    Upload new photographs to change the backgrounds on your public website.
  </p>

  <div className="appearance-grid">
    <div className="appearance-card">
      <h4>Homepage hero background</h4>
      {siteBackgrounds.hero && (
        <img src={siteBackgrounds.hero} alt="Homepage background preview"/>
      )}
      <label className="button ghost">
        <Upload size={16}/> Choose new photograph
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={e => uploadBackground('hero', e.target.files[0])}
        />
      </label>
    </div>

    <div className="appearance-card">
      <h4>Showroom background</h4>
      {siteBackgrounds.showroom && (
        <img src={siteBackgrounds.showroom} alt="Showroom background preview"/>
      )}
      <label className="button ghost">
        <Upload size={16}/> Choose new photograph
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={e => uploadBackground('showroom', e.target.files[0])}
        />
      </label>
    </div>
  </div>
</div>
        <div className="employee-management">
      <h3 className="admin-section-title">Employee Management</h3>
                <form
        className="form-card"
        onSubmit={e => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const photo = f.get('photo');

          saveEmployee({
            name: f.get('name'),
            job_title: f.get('job_title'),
            phone: f.get('phone'),
            display_order: f.get('display_order'),
            is_active: f.get('is_active') === 'on',
            photo_path: null,
            photoFile: photo?.size ? photo : null
          }, null);

          e.currentTarget.reset();
        }}
      >
        <div className="form-heading">
          <h3>Add a team member</h3>
          <span>Enter their details below</span>
        </div>

        <div className="form-grid">
          <label>
            Employee name *
            <input name="name" required maxLength="100"/>
          </label>

          <label>
            Job title *
            <input name="job_title" required maxLength="100"/>
          </label>

          <label>
            Phone number
            <input name="phone" type="tel" maxLength="30"/>
          </label>

          <label>
            Display order
            <input
  name="display_order"
  type="number"
  min="1"
  step="1"
  defaultValue={nextDisplayOrder}
  required
/>
          </label>

          <label className="full upload-label">
            Profile photograph
            <input name="photo" type="file" accept="image/jpeg,image/png,image/webp"/>
          </label>

          <label className="consent full">
            <input name="is_active" type="checkbox" defaultChecked/>
            Display this employee on the public website
          </label>
        </div>

        <button className="button primary submit-button" type="submit">
          Add employee <ArrowRight size={17}/>
        </button>
      </form>
                <h3 className="admin-section-title">Current team members</h3>

      {employees.length === 0 ? (
        <p className="placeholder-note">No employees have been added yet.</p>
      ) : (
        <div className="admin-list">
          {employees.map(person => {
            const photoUrl = person.photo_path
              ? supabase.storage
                  .from('employee-photos')
                  .getPublicUrl(person.photo_path).data.publicUrl
              : null;

            return (
              <article className="admin-vehicle" key={person.id}>
                <div className="admin-vehicle-main">
                  <div className="admin-thumb">
                    {photoUrl
                      ? <img src={photoUrl} alt={person.name}/>
                      : <Wrench/>
                    }
                  </div>
                  <div>
                    <h4>{person.name}</h4>
                    <p>{person.job_title}</p>
                    <small>{person.phone || 'No phone number added'}</small>
                    <small>{person.is_active ? 'Visible on website' : 'Hidden from website'}</small>
                    <button
  className="button ghost"
  type="button"
  onClick={() => saveEmployee({
    name: person.name,
    job_title: person.job_title,
    phone: person.phone || '',
    display_order: person.display_order,
    is_active: !person.is_active,
    photo_path: person.photo_path,
    photoFile: null
  }, person.id)}
>
  {person.is_active ? 'Hide from website' : 'Show on website'}
</button>
 <div className="admin-actions">
  <button
    className="button danger"
    type="button"
    onClick={() => removeEmployee(person)}
  >
    <Trash2 size={16}/> Delete
  </button>
</div>

<button
  className="button ghost"
  type="button"
  onClick={() => setEditingEmployee(person)}
>
  Edit details
</button>

{editingEmployee?.id === person.id && (
  <form
    className="form-card"
    onSubmit={e => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const photo = f.get('photo');

      saveEmployee({
        name: f.get('name'),
        job_title: f.get('job_title'),
        phone: f.get('phone'),
        display_order: f.get('display_order'),
        is_active: f.get('is_active') === 'on',
        photo_path: person.photo_path,
        photoFile: photo?.size ? photo : null
      }, person.id);

      setEditingEmployee(null);
    }}
  >
    <div className="form-grid">
      <label>
        Employee name *
        <input name="name" required defaultValue={person.name}/>
      </label>

      <label>
        Job title *
        <input name="job_title" required defaultValue={person.job_title}/>
      </label>

      <label>
        Phone number
        <input name="phone" type="tel" defaultValue={person.phone || ''}/>
      </label>

      <label>
  Display order
  <input
    name="display_order"
    type="number"
    min="1"
    step="1"
    defaultValue={person.display_order}
    required
  />
</label>

      <label className="full upload-label">
        Change photograph
        <input name="photo" type="file" accept="image/jpeg,image/png,image/webp"/>
      </label>

      <label className="consent full">
        <input name="is_active" type="checkbox" defaultChecked={person.is_active}/>
        Display this employee on the public website
      </label>
    </div>

    <button className="button primary" type="submit">Save changes</button>
    <button className="button ghost" type="button" onClick={() => setEditingEmployee(null)}>Cancel</button>
  </form>
)}         
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
    <h3 className="admin-section-title">Awaiting approval</h3>
    {pending.length ? <div className="admin-list">{pending.map(v => <AdminVehicle key={v.id} vehicle={v} pending moderate={moderate} remove={remove}/>)}</div> : <div className="empty-state compact"><Check/><h3>All caught up</h3><p>There are no pending submissions.</p></div>}
    <h3 className="admin-section-title">Published gallery</h3>
    {published.length ? <div className="admin-list">{published.map(v => <AdminVehicle key={v.id} vehicle={v} moderate={moderate} remove={remove}/>)}</div> : <p className="placeholder-note">No published vehicles yet.</p>}
  </PageHero>;
}

function AdminVehicle({ vehicle, pending, moderate, remove }) {
  return <article className="admin-vehicle"><div className="admin-vehicle-main"><div className="admin-thumb"><Wrench/></div><div><h4>{vehicle.vehicle_make_model}</h4><p>{vehicle.customer_name} {vehicle.vehicle_year ? `• ${vehicle.vehicle_year}` : ''}</p><small>{vehicle.description || 'No description provided'}</small></div></div><div className="admin-actions">{pending && <><button className="icon-action approve" title="Approve" onClick={() => moderate(vehicle.id, 'approved')}><Check/></button><button className="icon-action reject" title="Reject" onClick={() => moderate(vehicle.id, 'rejected')}><XCircle/></button></>}<button className="icon-action delete" title="Delete" onClick={() => remove(vehicle.id)}><Trash2/></button></div></article>;
}

function PageHero({ eyebrow, title, description, children }) {
  return <section className="page-section"><div className="page-heading"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{children}</section>;
}

createRoot(document.getElementById('root')).render(<App/>);
