import { useEffect, useState } from 'react';
import Home from './Home.jsx';
import PlantPage from './PlantPage.jsx';
import PlantForm from './PlantForm.jsx';
import { TreeView, Care, Settings } from './Other.jsx';
import Help from './Help.jsx';
import ShareSettings from './Share.jsx';
import ViewApp from './View.jsx';
import { Icon } from './ui.jsx';

function useRoute() {
  const read = () => location.hash.slice(1) || '/';
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const f = () => { setRoute(read()); window.scrollTo(0, 0); };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return route;
}

export default function App() {
  const route = useRoute();
  const [path, qs] = route.split('?');
  const parts = path.split('/').filter(Boolean);
  const params = new URLSearchParams(qs || '');
  const isForm = parts[0] === 'new' || parts[2] === 'edit';

  // view-only showcase for other people: no navigation to the owner's screens
  if (parts[0] === 'v') return <div className="app no-nav"><ViewApp parts={parts.slice(1)} /></div>;

  let screen;
  if (parts[0] === 'p' && parts[2] === 'edit') screen = <PlantForm key={route} id={parts[1]} />;
  else if (parts[0] === 'p') screen = <PlantPage key={parts[1]} id={parts[1]} />;
  else if (parts[0] === 'new') screen = <PlantForm key={route} parentId={params.get('parent')} />;
  else if (parts[0] === 'tree') screen = <TreeView id={parts[1]} />;
  else if (parts[0] === 'care') screen = <Care />;
  else if (parts[0] === 'settings') screen = <Settings />;
  else if (parts[0] === 'help') screen = <Help />;
  else if (parts[0] === 'share') screen = <ShareSettings />;
  else screen = <Home />;

  const tab = parts[0] === 'care' ? 'care' : 'home';
  return (
    <div className={'app' + (isForm ? ' no-nav' : '')}>
      {screen}
      {!isForm && (
        <nav className="nav">
          <a href="#/" className={tab === 'home' ? 'on' : ''}><Icon name="leaf" /><span>Коллекция</span></a>
          <a href="#/new" className="plus-wrap" aria-label="Добавить растение"><span className="plus"><Icon name="plus" size={26} /></span></a>
          <a href="#/care" className={tab === 'care' ? 'on' : ''}><Icon name="drop" /><span>Уход</span></a>
        </nav>
      )}
    </div>
  );
}
