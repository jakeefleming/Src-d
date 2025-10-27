import './Button.css';

function Button({ children, variant = 'primary', className = '', disabled = false, ...props }) {
  const baseClasses = `btn ${variant === 'primary' ? 'btn-primary' : 'btn-secondary'} ${disabled ? 'btn-disabled' : ''}`;
  
  return (
    <button 
      className={`${baseClasses} ${className}`}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  );
}

export default Button;
