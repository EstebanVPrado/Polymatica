import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
const root = '/Users/estebanvindasprado/Documents/software_projects/Notion but with AI/app'
const vite = await createServer({
  configFile: `${root}/vite.config.ts`,
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})

const { NotesTree } = await vite.ssrLoadModule('/src/components/NotesTree.tsx')
const { effectiveFileProject, userProjects } = await vite.ssrLoadModule('/shared/types.ts')

const note = (partial) => ({
  id: partial.id,
  name: partial.name,
  folder: partial.folder,
  type: 'note',
  extension: '.md',
  icon: '',
  updatedAt: '',
  localPath: '',
  project: partial.project,
})

const parent = note({
  id: 'n1',
  name: 'On Ex-Nihlo.md',
  folder: 'notes',
  project: 'projects/metaphysics',
})
const child = note({
  id: 'n2',
  name: 'Child page.md',
  folder: 'notes/On Ex-Nihlo',
})
const loose = note({ id: 'n3', name: 'Loose note.md', folder: 'notes' })
const marker = {
  id: 'marker',
  name: '.project.json',
  folder: 'projects/metaphysics',
  type: 'file',
  extension: '.json',
  icon: '',
  updatedAt: '',
  localPath: '',
  textContent: JSON.stringify({ schema: 'daedalus.project.v1', name: 'Metaphysics' }),
}
const folder = {
  id: 'folder',
  name: 'metaphysics',
  folder: 'projects',
  type: 'folder',
  extension: '',
  icon: '',
  updatedAt: '',
  localPath: '',
}
const files = [parent, child, loose, marker, folder]
const projects = userProjects(files)

const labelFor = (activeProject) => (file) =>
  activeProject === null
    ? projects.find((project) => project.folder === effectiveFileProject(file, files))?.name
    : undefined

const props = (activeProject) => ({
  notes: [parent, child, loose],
  projectFolders: new Set(),
  favorites: new Set(['notes/On Ex-Nihlo.md']),
  expandedPaths: new Set(['notes/On Ex-Nihlo.md']),
  activeFileId: '',
  searchQuery: '',
  onOpenFile: () => {},
  onCreateChild: () => {},
  onNest: () => {},
  onReorder: () => {},
  onToggleExpanded: () => {},
  itemDragProps: () => ({}),
  renderInlineRename: () => null,
  renameKey: null,
  openMenuId: null,
  openRowMenu: () => {},
  projectLabelFor: labelFor(activeProject),
})

const allHtml = renderToStaticMarkup(React.createElement(NotesTree, props(null)))
const filteredHtml = renderToStaticMarkup(
  React.createElement(NotesTree, props('projects/metaphysics'))
)

const beside = (html, title) => {
  const start = html.indexOf(`>${title}<`)
  if (start < 0) return null
  return html.slice(start, start + 280)
}

const checks = {
  projectsResolved: projects.map((project) => project.name),
  parentInAll: beside(allHtml, 'On Ex-Nihlo'),
  childInAll: beside(allHtml, 'Child page'),
  looseInAll: beside(allHtml, 'Loose note'),
  favoriteCount: (allHtml.match(/title="Metaphysics"/g) ?? []).length,
  filteredHasLabel: filteredHtml.includes('Metaphysics'),
}

console.log(JSON.stringify(checks, null, 2))
await vite.close()
