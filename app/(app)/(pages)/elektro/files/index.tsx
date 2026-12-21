import { ElektroList } from '@/components/elektro/ElektroList';
import { describeElektroFile } from '@/components/elektro/rows';
import { ListElektroFilesDocument, type ListFileFragment } from '@/lib/elektro/api/graphql';

export default function ElektroFilesScreen() {
  return (
    <ElektroList<ListFileFragment>
      document={ListElektroFilesDocument}
      field="files"
      describe={describeElektroFile}
      what="files"
      empty={{ title: 'No files', description: 'Uploaded recordings show up here.' }}
    />
  );
}
