
      export interface PossibleTypesResultData {
        possibleTypes: {
          [key: string]: string[]
        }
      }
      const result: PossibleTypesResultData = {
  "possibleTypes": {
    "ExperimentLayer": [
      "AnnotationLayer",
      "EventsLayer",
      "HeatmapLayer",
      "PointLayer",
      "SeriesLayer",
      "SpikesLayer",
      "TraceLayer",
      "WaveformLayer"
    ],
    "FileLinkContainer": [
      "AnnotationCollection",
      "ArrayDataset",
      "SparseDataset",
      "TableDataset"
    ],
    "FolderChild": [
      "AnnotationCollection",
      "ArrayDataset",
      "File",
      "Folder",
      "SparseDataset",
      "TableDataset"
    ],
    "InViewSource": [
      "AnnotationCollection",
      "ArrayDataset",
      "DataArray",
      "Lens",
      "SparseDataset",
      "TableDataset"
    ],
    "Resident": [
      "AnnotationCollection",
      "ArrayDataset",
      "DataArray",
      "FitSpec",
      "Lens",
      "NeuronModel",
      "SparseDataset",
      "TableDataset"
    ],
    "Transformation": [
      "AffineTransformation",
      "ByDimensionTransformation",
      "FieldTransformation",
      "IdentityTransformation",
      "MapAxisTransformation",
      "RotationTransformation",
      "ScaleTransformation",
      "SequenceTransformation",
      "TranslationTransformation",
      "UnmappableTransformation"
    ],
    "_Entity": [
      "AcquisitionMetadata",
      "AffineTransformation",
      "Annotation",
      "AnnotationCollection",
      "AnnotationLayer",
      "App",
      "ArrayDataset",
      "Axis",
      "BigFileStore",
      "ByDimensionTransformation",
      "ChannelLabel",
      "Client",
      "Column",
      "CoordinateAnchor",
      "CoordinateSystem",
      "DataArray",
      "EventsLayer",
      "FieldTransformation",
      "File",
      "FileLink",
      "Folder",
      "HeatmapLayer",
      "IdentityTransformation",
      "Lens",
      "MapAxisTransformation",
      "Mechanism",
      "MediaStore",
      "Organization",
      "ParquetStore",
      "PointLayer",
      "RecordingSite",
      "Release",
      "RigState",
      "RotationTransformation",
      "ScaleTransformation",
      "SequenceTransformation",
      "SeriesLayer",
      "SimulationState",
      "SparseArray",
      "SparseAxisReference",
      "SparseDataset",
      "SparseStore",
      "SpikesLayer",
      "StimulusSite",
      "TableDataset",
      "TraceLayer",
      "TranslationTransformation",
      "UnmappableTransformation",
      "User",
      "ValueHistogram",
      "ValueUnit",
      "WaveformLayer",
      "ZarrStore"
    ]
  }
};
      export default result;
    