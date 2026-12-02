// mammoth (lecture des .docx) n'a pas de types TypeScript :
// on décrit ici la seule fonction qu'on utilise.
declare module 'mammoth' {
  const mammoth: {
    convertToHtml(input: { arrayBuffer: ArrayBuffer }): Promise<{ value: string }>
  }
  export default mammoth
}
