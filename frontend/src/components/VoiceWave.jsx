import { motion } from 'framer-motion';

const BAR_HEIGHTS = [0.35, 0.75, 0.5, 1, 0.65, 0.9, 0.45, 0.8, 0.4];

export default function VoiceWave({ active = false }) {
  return (
    <div className="flex items-center gap-1 h-8 px-2" aria-hidden="true">
      {BAR_HEIGHTS.map((scale, index) => (
        <motion.span
          key={index}
          className="w-1 rounded-full bg-gradient-to-t from-teal-500 to-cyan-300"
          animate={{
            height: active
              ? [`${scale * 14}px`, `${Math.min(28, scale * 30)}px`, `${scale * 10}px`]
              : [`${scale * 10}px`, `${scale * 18}px`, `${scale * 10}px`],
            opacity: active ? [0.7, 1, 0.7] : [0.45, 0.8, 0.45],
          }}
          transition={{
            duration: active ? 0.55 : 1.6,
            repeat: Infinity,
            ease: 'easeInOut',
            delay: index * 0.08,
          }}
        />
      ))}
    </div>
  );
}
