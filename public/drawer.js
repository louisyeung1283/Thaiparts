export function closeDrawer(restoreFocus = true) {
  const drawer = document.querySelector('dialog.tp-drawer[open]');
  if (!drawer) return;
  const trigger = drawer.returnFocus;
  drawer.close();
  drawer.remove();
  if (restoreFocus && trigger?.isConnected) trigger.focus({preventScroll:true});
}

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog:modal')) return;
  if (document.querySelector('dialog.tp-drawer[open]')) {
    event.preventDefault();
    closeDrawer();
  }
});

export function showDrawer(drawer, trigger) {
  closeDrawer(false);
  drawer.classList.add('tp-drawer');
  drawer.returnFocus = trigger;
  drawer.show();
}
