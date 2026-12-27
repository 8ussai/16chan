import { useState, type CSSProperties } from 'react'
import type { PostImage } from '../api/client.ts'
import { Slider } from './Slider.tsx'

/** The pictures of a post: a slider when there are many. */
export function PostPictures({ images }: { images: PostImage[] }) {
  if (images.length === 1) return <PostPicture image={images[0]} name="صورة المنشور" />
  return (
    <Slider
      items={images.map((image, index) => (
        <PostPicture key={image.url} image={image} name={`الصورة ${index + 1} من ${images.length}`} />
      ))}
    />
  )
}

/** One picture. A click opens it in full. */
function PostPicture({ image, name }: { image: PostImage; name: string }) {
  const [broken, setBroken] = useState(false)
  if (broken) return <p className="picture-missing">الصورة غير متاحة</p>

  // The CSS uses the size to keep the space of the picture before it arrives.
  const size = { '--width': image.width, '--height': image.height } as CSSProperties
  return (
    <a href={image.url} target="_blank" rel="noopener noreferrer" className="post-picture" style={size}>
      <img
        src={image.url}
        width={image.width}
        height={image.height}
        alt={name}
        loading="lazy"
        draggable={false}
        onError={() => setBroken(true)}
      />
    </a>
  )
}
