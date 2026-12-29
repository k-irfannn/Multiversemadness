# Material sources

The project uses local WebP derivatives of the following [CC0 ambientCG assets](https://docs.ambientcg.com/license/).

| Source | Usage |
| --- | --- |
| [Bark 001](https://ambientcg.com/view?id=Bark001) | 2K JPG set for the trunk, branches and roots |
| [Leaf 001](https://ambientcg.com/view?id=Leaf001) | 1K JPG set for the leaf faces and stems |
| [Moss 001](https://ambientcg.com/view?id=Moss001) | 1K JPG set blended over damp bark |
| [Rock 030](https://ambientcg.com/view?id=Rock030) | 1K JPG set for the Citadel and rubble |

Color maps are sRGB. Leaf opacity occupies the color texture's alpha channel. Normal maps use the OpenGL orientation and linear data. The linear surface textures pack ambient occlusion, roughness and displacement into red, green and blue. Bark 001 lacks a dedicated occlusion map, so the red channel contains height as a crevice mask.

[Physically Based](https://physicallybased.info/) supplies the linear RGB starting values for brass, gold and water. The scene uses artistic adjustments for aged finishes and estimates water depth from the shoreline.
