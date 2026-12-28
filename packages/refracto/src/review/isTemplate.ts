/** What generators replace, such as `__PACKAGE_NAME__`, `{{ name }}`, `<%= name %>`, `${name}`, and `%NAME%`. */
const PLACEHOLDER = /__[a-z]\w*__|\{\{|<%|\$\{|%[a-z]\w*%/i

/** The endings that generators give a file that isn't finished. */
const TEMPLATE_PACKAGE_FILE = /^package\.json\.(?:ejs|eta|hbs|handlebars|liquid|mustache|njk|t|template|tmpl|tpl)$/

/**
 * Whether a folder is where a generator copies new packages from. Its Storybook doesn't work until someone has filled in the
 * placeholders. `packageName` is null when there is no name to read, and `fileNames` are the files directly in the folder.
 */
export function isTemplate(packageName: string | null, fileNames: readonly string[]): boolean {
  return packageName === null
    ? fileNames.some((name) => TEMPLATE_PACKAGE_FILE.test(name))
    : PLACEHOLDER.test(packageName)
}
